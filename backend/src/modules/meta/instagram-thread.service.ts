import {
  chatAuthors,
  replySignature,
} from '../../common/utils/staff-signature.util';
import { detectReplyLang } from '../customer-bot-ai/customer-bot-ai-rules';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { InstagramAiAgentService, chatIdOf } from './instagram-ai-agent.service';
import { InstagramInboxService } from './instagram-inbox.service';
import { MetaGraphClient, MetaGraphError } from './meta-graph.client';
import {
  INSTAGRAM_REPLY_WINDOW_HOURS,
  INSTAGRAM_TEXT_MAX_BYTES,
  replyWindowOpen,
} from './meta-webhook-rules';

/**
 * Murojaatdagi Instagram suhbati: o'qish va Cleanet'dan javob yozish.
 * Suhbat ODAM bo'yicha (hisob + IGSID) — oldingi murojaatlardagi xabarlar
 * ham ko'rinadi. Javob faqat Meta oynasida: mijozning oxirgi xabaridan
 * `INSTAGRAM_REPLY_WINDOW_HOURS` soat (`HUMAN_AGENT` belgisi ulanmagan).
 */

/** AI faol, lekin mijoz xabari shuncha vaqt javobsiz — «AI javob bermadi». */
const AI_SILENT_AFTER_MS = 3 * 60_000;

@Injectable()
export class InstagramThreadService {
  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly requests: Repository<CustomerOrderRequest>,
    @InjectRepository(InstagramMessage)
    private readonly messages: Repository<InstagramMessage>,
    @InjectRepository(CompanyInstagramAccount)
    private readonly accounts: Repository<CompanyInstagramAccount>,
    private readonly tenant: TenantService,
    private readonly graph: MetaGraphClient,
    private readonly platform: PlatformSettingsService,
    private readonly agent: InstagramAiAgentService,
    private readonly inbox: InstagramInboxService,
  ) {}

  /**
   * `withDetail` — texnik sabab (model xatosi matni) faqat rahbarga, boshqalarga
   * faqat sabab turi («chegara», «javob rad etildi»).
   */
  async thread(requestId: string, withDetail = false) {
    const request = await this.instagramRequest(requestId);
    // Profil surati eskirgan bo'lsa — fonda (javobni kutdirmaydi).
    void this.inbox.refreshProfile(request).catch(() => undefined);
    const rows = await this.messages.find({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId!,
        igsid: request.instagramSenderId!,
      },
      order: { sentAt: 'ASC' },
      take: 200,
    });
    const lastIn = [...rows].reverse().find((r) => r.direction === 'in');
    const aiActive = await this.agent.isActive(request.id);
    const authors = await chatAuthors(
      this.requests.manager,
      rows.map((r) => r.sentById),
    );
    return {
      username: request.instagramUsername,
      canReply: replyWindowOpen(lastIn?.sentAt ?? null),
      replyWindowHours: INSTAGRAM_REPLY_WINDOW_HOURS,
      // AI hozir shu suhbatni olib boryapti — operator yozsa AI jim bo'ladi.
      aiActive,
      // Korxona AI'ni yoqqan — ekranda «AI'ni to'xtatish / AI'ga qaytarish».
      aiAvailable: await this.agent.enabled(request.companyId),
      // AI oxirgi xabarga javob bera olmagan bo'lsa — nega (operator ko'rsin).
      aiIssue: await this.aiIssue(request, rows, withDetail, aiActive),
      // AI hozir javob yozyapti — operator ekranida «AI yozmoqda…».
      // Faqat AI FAOL bo'lsa — operator rejimida kutish taymeri «yozmoqda»
      // emas (jonli sinovda operator yozgandan keyin ham ko'ringan).
      aiTyping: aiActive && this.agent.isThinking(request.id),
      messages: rows.map((r) => ({
        id: r.id,
        direction: r.direction,
        text: r.text,
        attachments: r.attachments,
        sentAt: r.sentAt.toISOString(),
        sentById: r.sentById,
        sentBy: r.sentById ? (authors.get(r.sentById) ?? null) : null,
        byAi: r.byAi,
        readAt: r.readAt?.toISOString() ?? null,
      })),
    };
  }

  /** AI jurnalidagi shu suhbatning oxirgi yozuvi — javob bo'lmagan bo'lsa. */
  private async aiIssue(
    request: CustomerOrderRequest,
    rows: InstagramMessage[],
    withDetail: boolean,
    aiActive: boolean,
  ): Promise<{ outcome: string; detail: string | null; at: string } | null> {
    const [last]: { outcome: string; detail: string | null; created_at: Date }[] =
      await this.messages.query(
        `SELECT outcome, detail, created_at FROM customer_bot_ai_messages
          WHERE company_id = $1 AND chat_id = $2
          ORDER BY created_at DESC LIMIT 1`,
        [
          request.companyId,
          chatIdOf(request.instagramAccountId!, request.instagramSenderId!),
        ],
      );
    const humanAfter = (at: Date) =>
      rows.some((r) => r.direction === 'out' && !r.byAi && r.sentAt > at);
    if (last && last.outcome !== 'answered') {
      // Undan keyin operator javob yozgan bo'lsa — eskirgan (shablon emas).
      const issueAt = new Date(last.created_at);
      if (humanAfter(issueAt)) return null;
      return {
        outcome: last.outcome,
        detail: withDetail ? last.detail : null,
        at: issueAt.toISOString(),
      };
    }
    // Chegara jurnalga yozilmaydi (model chaqirilmaydi) — belgi murojaatda.
    // Jonli holat: «AI javob beryapti» turib, mijoz savoli javobsiz qolgan.
    const handoff = request.aiHandoffAt;
    const reason = request.aiHandoffReason;
    if (handoff && (reason === 'limit' || reason === 'failed')) {
      const aiAfter = rows.some(
        (r) => r.direction === 'out' && r.byAi && r.sentAt > handoff,
      );
      if (!aiAfter && !humanAfter(handoff)) {
        return { outcome: reason, detail: null, at: handoff.toISOString() };
      }
    }
    // Mijozning oxirgi xabari javobsiz va AI uni ko'rib chiqmagan.
    const lastRow = rows[rows.length - 1];
    if (
      aiActive &&
      lastRow?.direction === 'in' &&
      Date.now() - lastRow.sentAt.getTime() > AI_SILENT_AFTER_MS &&
      !this.agent.isThinking(request.id)
    ) {
      return { outcome: 'unanswered', detail: null, at: lastRow.sentAt.toISOString() };
    }
    return null;
  }

  async setAiMode(requestId: string, active: boolean) {
    const request = await this.instagramRequest(requestId);
    if (request.status !== 'pending') {
      throw new BadRequestException('Murojaat yopilgan');
    }
    await this.agent.setMode(request, active);
    return this.thread(request.id);
  }

  /** AI qoralamasi — mijozga yuborilmaydi, operator tuzatib yuboradi. */
  async draft(requestId: string) {
    const request = await this.instagramRequest(requestId);
    if (request.status !== 'pending') {
      throw new BadRequestException('Murojaat yopilgan');
    }
    return this.agent.draft(request);
  }

  async send(requestId: string, rawText: string, userId: string) {
    const text = rawText?.trim() ?? '';
    if (!text) throw new BadRequestException('Xabar bo‘sh');
    if (Buffer.byteLength(text, 'utf8') > INSTAGRAM_TEXT_MAX_BYTES) {
      throw new BadRequestException('Xabar juda uzun (Instagram chegarasi)');
    }
    const request = await this.instagramRequest(requestId);
    const lastIn = await this.messages.findOne({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId!,
        igsid: request.instagramSenderId!,
        direction: 'in',
      },
      order: { sentAt: 'DESC' },
    });
    if (!replyWindowOpen(lastIn?.sentAt ?? null)) {
      throw new BadRequestException(
        `Mijozning oxirgi xabaridan ${INSTAGRAM_REPLY_WINDOW_HOURS} soat o‘tgan — Instagram endi javobga ruxsat bermaydi. Qo‘ng‘iroq qiling yoki mijoz yana yozishini kuting.`,
      );
    }
    const account = await this.accounts.findOne({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId!,
        disconnectedAt: IsNull(),
      },
      select: ['id', 'accessToken'],
    });
    const token = this.platform.openValue(account?.accessToken);
    if (!account || !token) {
      throw new BadRequestException(
        'Instagram hisobi uzilgan — «Sozlamalar → Instagram» da qayta ulang',
      );
    }
    const signature = await replySignature(this.requests.manager, {
      companyId: request.companyId,
      userId,
      lang: detectReplyLang(lastIn?.text ?? '') ?? 'uz-latn',
    });
    // Uzun javob imzo bilan chegaradan oshsa — imzosiz ketadi: xabarning
    // o'zi muhimroq, operator nega ketmaganini tushunmasdi.
    const signed = signature ? `${signature}\n${text}` : text;
    const outgoing =
      Buffer.byteLength(signed, 'utf8') > INSTAGRAM_TEXT_MAX_BYTES
        ? text
        : signed;
    let mid: string | null;
    try {
      mid = await this.graph.sendText(
        token,
        request.instagramAccountId!,
        request.instagramSenderId!,
        outgoing,
      );
    } catch (err) {
      const message =
        err instanceof MetaGraphError ? err.message : 'Meta xatosi';
      await this.accounts.update({ id: account.id }, { lastError: message });
      throw new BadRequestException(`Instagram yubormadi: ${message}`);
    }
    const now = new Date();
    // Meta keyin shu xabarni `is_echo` bilan qaytaradi — `mid` bir xil,
    // shuning uchun takror yozilmaydi.
    if (mid) {
      await this.messages
        .createQueryBuilder()
        .insert()
        .values({
          companyId: request.companyId,
          mid,
          igAccountId: request.instagramAccountId!,
          igsid: request.instagramSenderId!,
          direction: 'out',
          text,
          attachments: [],
          sentAt: now,
          requestId: request.id,
          sentById: userId,
        })
        .orIgnore()
        .execute();
      // Echo bizdan oldin kelgan bo'lsa matn imzo bilan yozilgan — o'z matni qo'yiladi.
      await this.messages.update(
        { mid },
        { sentById: userId, requestId: request.id, text },
      );
    }
    // Operator yozdi — «Operator kerak» belgisi hal bo'ldi.
    await this.requests.update(
      { id: request.id },
      {
        aiHandoffAt: null,
        aiHandoffReason: null,
        // Yozgan operator — mas'ul (hali hech kim olmagan bo'lsa).
        ...(request.ownerId ? {} : { ownerId: userId, ownerAt: now }),
        ...(request.firstContactAt
          ? {}
          : { firstContactAt: now, firstContactById: userId, handledById: userId }),
      },
    );
    return this.thread(request.id);
  }

  private async instagramRequest(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const request = await this.requests.findOne({ where: { id, companyId } });
    if (!request?.instagramSenderId || !request.instagramAccountId) {
      throw new NotFoundException('Instagram murojaati topilmadi');
    }
    return request;
  }
}
