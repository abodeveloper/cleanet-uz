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
import { InstagramAiAgentService } from './instagram-ai-agent.service';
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
  ) {}

  async thread(requestId: string) {
    const request = await this.instagramRequest(requestId);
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
    return {
      username: request.instagramUsername,
      canReply: replyWindowOpen(lastIn?.sentAt ?? null),
      replyWindowHours: INSTAGRAM_REPLY_WINDOW_HOURS,
      // AI hozir shu suhbatni olib boryapti — operator yozsa AI jim bo'ladi.
      aiActive: await this.agent.isActive(request.id),
      // Korxona AI'ni yoqqan — ekranda «AI'ni to'xtatish / AI'ga qaytarish».
      aiAvailable: await this.agent.enabled(request.companyId),
      // AI hozir javob yozyapti — operator ekranida «AI yozmoqda…».
      aiTyping: this.agent.isThinking(request.id),
      messages: rows.map((r) => ({
        id: r.id,
        direction: r.direction,
        text: r.text,
        attachments: r.attachments,
        sentAt: r.sentAt.toISOString(),
        sentById: r.sentById,
        byAi: r.byAi,
        readAt: r.readAt?.toISOString() ?? null,
      })),
    };
  }

  async setAiMode(requestId: string, active: boolean) {
    const request = await this.instagramRequest(requestId);
    if (request.status !== 'pending') {
      throw new BadRequestException('Murojaat yopilgan');
    }
    await this.agent.setMode(request, active);
    return this.thread(request.id);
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
    let mid: string | null;
    try {
      mid = await this.graph.sendText(
        token,
        request.instagramAccountId!,
        request.instagramSenderId!,
        text,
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
      await this.messages.update({ mid }, { sentById: userId, requestId: request.id });
    }
    if (!request.firstContactAt) {
      await this.requests.update(
        { id: request.id },
        { firstContactAt: now, firstContactById: userId, handledById: userId },
      );
    }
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
