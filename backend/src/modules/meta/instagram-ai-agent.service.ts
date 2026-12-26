import { businessDateKey } from '../../common/utils/business-time.util';
import {
  CUSTOMER_PHOTO_MAX_BYTES,
  photoChatText,
  withoutPhotoNote,
} from '../customer-bot-ai/customer-photo-rules';
import { CUSTOMER_VOICE_MAX_BYTES } from '../customer-bot-ai/customer-voice-rules';
import { requestAddonFields } from '../../common/utils/service-addons.util';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, IsNull, MoreThan, Repository } from 'typeorm';
import { NotificationCategory } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { Customer } from '../../entities/customer.entity';
import {
  CustomerOrderRequest,
  type OrderRequestService,
} from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import {
  saysPassedOn,
  cleanQuestion,
  dayNamedIn,
  detectReplyLang,
  leadNeedOf,
  isExistingCustomer,
  buildChatMemory,
  PAST_CHAT_DAYS,
  PAST_CHAT_LINES,
  pastChatText,
  CHAT_MEMORY_DAYS,
  CHAT_MEMORY_MESSAGES,
  type ChatMemoryRow,
  type CustomerAiReply,
  type CustomerBotAiFacts,
} from '../customer-bot-ai/customer-bot-ai-rules';
import {
  memoryStart,
  otherChannelRows,
} from '../customer-bot-ai/person-memory';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrderRequestsService } from '../order-requests/order-requests.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { CustomerBotAiBridge } from '../telegram-bot/customer-bot-ai.bridge';
import {
  isVoiceText,
  voiceChatText,
  withoutVoiceMark,
} from '../telegram-bot/telegram-media';
import { CustomerBotAiReplyService } from '../telegram-bot/customer-bot-ai-reply.service';
import {
  INSTAGRAM_AI_DEBOUNCE_MS,
  aiPausedNow,
  aiShouldAnswer,
  findUzPhones,
  phoneFromMessage,
  holdingMessage,
  humanTookOver,
  hasRealMedia,
  instagramReplyText,
  pendingRows,
  photoUrlOf,
  voiceUrlOf,
  withHeard,
  type InstagramAiHandoffReason,
} from './instagram-ai-rules';
import { MetaGraphClient } from './meta-graph.client';
import { INSTAGRAM_TEXT_MAX_BYTES } from './meta-webhook-rules';

/** AI suhbat xotirasi — Telegram bilan bir xil. */
const MEMORY_DAYS = CHAT_MEMORY_DAYS;
const MEMORY_MESSAGES = CHAT_MEMORY_MESSAGES;

/** O'z yuborgan javobimizning echo'si shu muddatda keladi. */
const ECHO_MEMORY_MS = 2 * 60_000;

/**
 * Instagram Direct'dagi AI sotuv agenti.
 *
 * Telegram botidagi AI bilan BIR model, BIR qoidalar va BIR tekshiruv
 * (`CustomerBotAiBridge` → `CustomerBotAiService`): narxni server hisoblaydi,
 * asossiz raqam va «buyurtma ochildi» da'vosi rad etiladi, sarf «Mijoz boti»
 * qatoriga yoziladi. Farqi faqat kanal: tugma va karta yo'q — AI tafsilotni
 * so'raydi, telefonni esa SERVER mijoz xabaridan oladi (`findUzPhone`).
 *
 * Ishlaydi: korxona yoqqan (`instagram_ai_enabled`), murojaat ochiq, operator
 * shu murojaatga hali yozmagan va murojaat operatorga o'tkazilmagan. Model
 * javob bera olmasa yoki mijoz odam so'rasa — `ai_handoff_at` va operatorga
 * xabar; shundan keyin AI bu murojaatda jim. Xato webhook'ni yiqitmaydi:
 * agent fonda ishlaydi (Meta 20 soniyada javob kutadi, model ko'proq o'ylaydi).
 */
@Injectable()
export class InstagramAiAgentService {
  private readonly logger = new Logger(InstagramAiAgentService.name);
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly running = new Set<string>();
  private readonly again = new Set<string>();
  /** AI hozir javob yozyapti — Cleanet'da «AI yozmoqda…» ko'rinadi. */
  private readonly thinking = new Set<string>();
  /** Sotuv murojaati aniqlanganda «yangi murojaat» xabari (inbox o'zi beradi). */
  private leadNotifier:
    | ((r: {
        companyId: string;
        requestId: string;
        ownerId: string | null;
        customer: string | null;
        text: string | null;
      }) => Promise<void>)
    | null = null;
  /** `hisob:igsid` → yuborilayotgan javoblarimiz (echo'ni tanish uchun). */
  private readonly sentEchoes = new Map<
    string,
    { text: string; at: number }[]
  >();

  constructor(
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(CustomerOrderRequest)
    private readonly requests: Repository<CustomerOrderRequest>,
    @InjectRepository(InstagramMessage)
    private readonly messages: Repository<InstagramMessage>,
    @InjectRepository(CompanyInstagramAccount)
    private readonly accounts: Repository<CompanyInstagramAccount>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    private readonly replies: CustomerBotAiReplyService,
    private readonly bridge: CustomerBotAiBridge,
    private readonly orderRequests: OrderRequestsService,
    private readonly graph: MetaGraphClient,
    private readonly platform: PlatformSettingsService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  setLeadNotifier(
    fn: NonNullable<InstagramAiAgentService['leadNotifier']>,
  ): void {
    this.leadNotifier = fn;
  }

  /**
   * Mijoz yozdi — bir necha xabarni ketma-ket yozish odatiy, shuning uchun
   * `INSTAGRAM_AI_DEBOUNCE_MS` kutib BITTA javob beriladi.
   */
  schedule(requestId: string): void {
    const prev = this.timers.get(requestId);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
      this.timers.delete(requestId);
      void this.run(requestId);
    }, INSTAGRAM_AI_DEBOUNCE_MS);
    timer.unref?.();
    this.timers.set(requestId, timer);
  }

  /**
   * «Mijoz yana yozdi» xabarini yubormaslik mumkinmi: AI faol VA operatorga
   * o'tkazilmagan. O'tkazilgan bo'lsa (AI yiqilgan, chegara) operator har
   * yangi xabarni bilishi shart — aks holda mijoz ikki tomondan javobsiz.
   */
  async handlesAlone(requestId: string): Promise<boolean> {
    const request = await this.requests.findOne({
      where: { id: requestId },
      select: [
        'id',
        'companyId',
        'status',
        'aiResumedAt',
        'aiPausedAt',
        'aiHandoffAt',
        'firstContactAt',
        'ownerAt',
        'handledAt',
      ],
    });
    if (!request || request.aiHandoffAt) return false;
    return this.mayAnswer(request);
  }

  /** Shu murojaatda AI hozir javob beryaptimi (operator yozmagan, to'xtatilmagan). */
  async isActive(requestId: string): Promise<boolean> {
    const request = await this.requests.findOne({
      where: { id: requestId },
      select: [
        'id',
        'companyId',
        'status',
        'aiResumedAt',
        'aiPausedAt',
        'firstContactAt',
        'ownerAt',
        'handledAt',
      ],
    });
    if (!request) return false;
    return this.mayAnswer(request);
  }

  isThinking(requestId: string): boolean {
    return this.thinking.has(requestId) || this.timers.has(requestId);
  }

  /** Echo bizning AI javobimizmi (Meta `mid` boshqacha qaytarsa ham). */
  isOwnEcho(igAccountId: string, igsid: string, text: string | null): boolean {
    if (!text) return false;
    const key = `${igAccountId}:${igsid}`;
    const now = Date.now();
    const list = (this.sentEchoes.get(key) ?? []).filter(
      (e) => now - e.at < ECHO_MEMORY_MS,
    );
    const i = list.findIndex((e) => e.text === text.trim());
    if (i >= 0) list.splice(i, 1);
    if (list.length) this.sentEchoes.set(key, list);
    else this.sentEchoes.delete(key);
    return i >= 0;
  }

  private async run(requestId: string): Promise<void> {
    if (this.running.has(requestId)) {
      this.again.add(requestId);
      return;
    }
    this.running.add(requestId);
    try {
      await this.answer(requestId);
    } catch (err) {
      this.logger.warn(`Instagram AI: ${String(err)}`);
    } finally {
      this.running.delete(requestId);
      if (this.again.delete(requestId)) this.schedule(requestId);
    }
  }

  private async answer(requestId: string): Promise<void> {
    let request = await this.requests.findOne({ where: { id: requestId } });
    if (
      !request ||
      request.source !== 'instagram' ||
      !request.instagramAccountId ||
      !request.instagramSenderId
    ) {
      return;
    }
    if (!(await this.mayAnswer(request))) return;

    // Javob shu paytgacha bo'lgan xabarlarga — model o'ylayotganda kelgan
    // xabar javobdan KEYIN tursin (keyingi aylana unga javob beradi).
    const readAt = new Date();
    const { pending: rows, talked } = await this.pendingOf(request.id);
    await this.readMedia(request, rows);
    // Ovoz va rasmni o'qish 10–20 soniya — shu orada operator yozgan bo'lishi mumkin.
    if (!(await this.mayAnswer(request))) return;
    const texts = rows
      .map((r) => r.text?.trim())
      .filter((t) => !!t) as string[];
    const heard = texts.filter(isVoiceText).map(withoutVoiceMark);
    const pending = texts.map(withoutVoiceMark).join('\n') || null;
    // Ko'rilmagan rasm / eshitilmagan ovoz / video — odam kerak.
    if (!pending) {
      if (rows.some(hasRealMedia)) await this.forwardMedia(request, talked);
      return;
    }
    // Raqam faqat YOZILGAN matndan: eshitilgan raqamda bitta xato — begona
    // odamning hisobiga ulash.
    // Rasm tavsifi ham mijozning so'zi emas.
    const typed = withoutPhotoNote(
      texts.filter((t) => !isVoiceText(t)).join('\n'),
    );

    // Telefon — AI emas, server topadi; odam bazada topiladi yoki yaratiladi.
    // Mijoz raqamni TUZATSA (boshqa raqam yozsa) — almashtiriladi, buyurtma
    // hali ochilmagan murojaatda (jonli sinovda «xato yozibman» e'tiborsiz edi).
    // Mijoz raqam yozdi (yoki tuzatdi) — operator qo'ng'iroq qiladi: bu murojaat.
    const phoneGiven =
      findUzPhones(typed).length > 0 ||
      !!phoneFromMessage(typed, request.customerPhone);
    if (await this.syncPhone(request.id, typed)) {
      request =
        (await this.requests.findOne({ where: { id: requestId } })) ?? request;
    }
    const customer = await this.confirmedCustomer(request);

    const chatId = chatIdOf(
      request.instagramAccountId!,
      request.instagramSenderId!,
    );
    // Mijoz Instagram'da «Ko'rildi» va «yozmoqda…» ni ko'radi — model 10–40
    // soniya o'ylaydi, belgisiz bu vaqt «e'tiborsiz qoldirdi» bo'lib tuyulardi.
    const token = await this.tokenFor(request);
    const typing = token ? this.keepTyping(token, request) : null;
    this.thinking.add(request.id);
    try {
      await this.reply(
        request,
        customer,
        chatId,
        pending,
        readAt,
        phoneGiven,
        heard,
      );
    } finally {
      this.thinking.delete(request.id);
      if (typing) clearInterval(typing);
    }
  }

  private async reply(
    request: CustomerOrderRequest,
    customer: Customer | null,
    chatId: string,
    pending: string,
    readAt: Date,
    phoneGiven = false,
    /** Ovozli xabarlardan eshitilgani — javob tepasida ko'rsatiladi. */
    heard: string[] = [],
  ): Promise<void> {
    const requestId = request.id;
    const facts = await this.replies.instagramFacts({
      companyId: request.companyId,
      chatId,
      customer,
      customerPhoneKnown: !!(customer?.phoneNumber ?? request.customerPhone),
      customerPhone: customer?.phoneNumber ?? request.customerPhone ?? null,
      identityPending: request.customerMatchCheck,
      profileName: request.customerName,
      operatorSaid: await this.operatorSaid(request.id),
    });
    if (!facts) return;

    // Suhbat xotirasi — Instagram yozishmasining o'zidan (7 kun, 20 xabar):
    // AI jurnali faqat 2 soat / 3 savolni eslardi va jonli sinovda zayavka
    // qoldirgan mijozga qayta «Assalomu alaykum, biz …» deb tanishtirgan.
    const memory = await this.conversationMemory(request);
    const answer = await this.bridge.ask({
      companyId: request.companyId,
      chatId,
      customerId: customer?.id ?? null,
      question: cleanQuestion(pending),
      facts: {
        ...facts,
        continuing: memory.history.length > 0,
        requestSummary: requestSummaryOf(request),
        pastChat: memory.pastChat.length ? memory.pastChat : undefined,
      },
      history: memory.history,
      customerText: memory.customerText,
    });
    if (answer === 'limit' || !answer) {
      // Mijoz javobsiz qolmaydi: shablon — lekin ketma-ket takrorlanmaydi
      // (oxirgi chiquvchi xabar allaqachon shablon bo'lsa jim; operatorga
      // har yangi xabar xabari boradi — `handlesAlone`).
      await this.handOff(request, answer === 'limit' ? 'limit' : 'failed');
      await this.claimLead(request, 'human', pending);
      const hold = holdingMessage(langOf(withoutPhotoNote(pending)));
      if ((await this.lastOutText(request.id)) !== hold) {
        await this.send(request, hold);
      }
      return;
    }

    // Model o'ylayotganda operator yozib qo'ygan bo'lishi mumkin.
    const fresh = await this.requests.findOne({ where: { id: requestId } });
    if (!fresh || !(await this.mayAnswer(fresh))) return;

    const locale = answer.lang === 'ru' ? 'ru' : 'uz';
    // To'lamoqchi — Instagram'da tugma yo'q: to'lov HAVOLASI server qo'shadi
    // (botdagi «To'lash» bilan bir qoida — `resolvePayLink`).
    const payLinks =
      answer.intent === 'pay' && customer && facts.canPayOnline
        ? await this.replies.payLinks(customer).catch(() => [])
        : [];
    const text = fitBytes(
      withHeard(
        instagramReplyText(
          answer,
          locale,
          await this.replies.companyPhone(fresh.companyId),
          payLinks,
        ),
        heard,
        locale,
      ),
    );
    const sent = await this.send(fresh, text, readAt);
    if (!sent) {
      await this.handOff(fresh, 'failed');
      return;
    }

    await this.applyPrefill(fresh, answer, facts, cleanQuestion(pending));
    // AI yana javob bera boshladi — «javob bera olmadi / chegara» belgisi eskirdi.
    if (
      fresh.aiHandoffReason === 'failed' ||
      fresh.aiHandoffReason === 'limit'
    ) {
      await this.requests.update(
        { id: fresh.id },
        { aiHandoffAt: null, aiHandoffReason: null },
      );
    }
    // Operator kerak — BELGI (AI suhbatni davom ettiradi).
    if (answer.intent === 'operator' || saysPassedOn(answer.answer))
      await this.handOff(fresh, 'operator');
    // Murojaat faqat kerak bo'lsa (Telegram bilan bir qoida — `leadNeedOf`):
    // sotuv qiziqishi, odam kerak, raqam yozdi yoki reklamadan keldi. AI o'zi
    // hal qilgan xizmat savoli («buyurtmam qayerda?», «rahmat») — murojaat
    // o'chiriladi, yozishma qoladi (keyingi murojaatga biriktiriladi).
    const need =
      leadNeedOf(answer, {
        existingCustomer: isExistingCustomer(facts),
        question: cleanQuestion(pending),
      }) ?? (phoneGiven || fresh.adId || fresh.campaignId ? 'sales' : null);
    if (need) await this.claimLead(fresh, need, pending);
    // Ovoz matnsiz kelgani uchun «yangi murojaat» xabari DARHOL ketgan —
    // murojaat o'chsa operator bo'sh havolani ochardi.
    else if (!heard.length) await this.dropIfNotLead(fresh.id);
  }

  /**
   * Murojaat — lead bo'ldi (bir marta, `notification_reminders` kaliti).
   * Sotuv qiziqishida «yangi murojaat» xabari SHU yerda (AI javobidan keyin);
   * odam kerak bo'lsa xabarni `handOff` beradi.
   */
  private async claimLead(
    request: CustomerOrderRequest,
    need: 'sales' | 'human',
    text: string,
  ): Promise<void> {
    const res: unknown = await this.requests.query(
      `INSERT INTO notification_reminders (company_id, reminder_key)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id`,
      [request.companyId, `igLead:${request.id}`],
    );
    const rows = rowsOf(res);
    if (!rows.length || need !== 'sales' || !this.leadNotifier) return;
    await this.leadNotifier({
      companyId: request.companyId,
      requestId: request.id,
      ownerId: request.ownerId,
      customer:
        request.customerName ??
        (request.instagramUsername ? `@${request.instagramUsername}` : null),
      text: text.slice(0, 140),
    }).catch(() => undefined);
  }

  /**
   * Hech qachon lead bo'lmagan, odam tegmagan Instagram murojaati — o'chadi,
   * yozishma murojaatsiz qoladi. Shart SQL'da (operator shu orada olgan
   * bo'lsa o'chmaydi).
   */
  private async dropIfNotLead(requestId: string): Promise<void> {
    await this.requests.manager.transaction(async (m) => {
      const res: unknown = await m.query(
        `DELETE FROM customer_order_requests r
          WHERE r.id = $1 AND r.source = 'instagram' AND r.status = 'pending'
            AND r.owner_id IS NULL AND r.first_contact_at IS NULL
            AND r.handled_at IS NULL AND r.ai_handoff_at IS NULL
            AND r.callback_at IS NULL AND r.ad_id IS NULL AND r.campaign_id IS NULL
            AND r.address_text IS NULL AND r.preferred_when = 'agree'
            AND jsonb_array_length(COALESCE(r.services, '[]'::jsonb)) = 0
            AND NOT EXISTS (SELECT 1 FROM notification_reminders n
                             WHERE n.reminder_key = 'igLead:' || r.id::text)
            AND NOT EXISTS (SELECT 1 FROM order_request_notes n WHERE n.request_id = r.id)
          RETURNING r.id`,
        [requestId],
      );
      if (!rowsOf(res).length) return;
      await m.query(
        `UPDATE instagram_messages SET request_id = NULL WHERE request_id = $1`,
        [requestId],
      );
    });
  }

  private async tokenFor(
    request: CustomerOrderRequest,
  ): Promise<string | null> {
    const account = await this.accounts.findOne({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId!,
        disconnectedAt: IsNull(),
      },
      select: ['id', 'accessToken'],
    });
    return this.platform.openValue(account?.accessToken) ?? null;
  }

  /** «Ko'rildi» bir marta, «yozmoqda…» javob tayyor bo'lguncha (~20 s yashaydi). */
  private keepTyping(
    token: string,
    request: CustomerOrderRequest,
  ): ReturnType<typeof setInterval> {
    const to = [
      token,
      request.instagramAccountId!,
      request.instagramSenderId!,
    ] as const;
    void this.graph.senderAction(...to, 'mark_seen').catch(() => undefined);
    const typing = () =>
      void this.graph.senderAction(...to, 'typing_on').catch(() => undefined);
    typing();
    const timer = setInterval(typing, 15_000);
    timer.unref?.();
    return timer;
  }

  private async mayAnswer(
    request: Pick<
      CustomerOrderRequest,
      | 'id'
      | 'companyId'
      | 'status'
      | 'aiResumedAt'
      | 'aiPausedAt'
      | 'firstContactAt'
      | 'ownerAt'
      | 'handledAt'
    >,
  ): Promise<boolean> {
    return aiShouldAnswer({
      enabled: await this.enabledFor(request.companyId),
      requestOpen: request.status === 'pending',
      // Odam murojaatni olgan (qo'ng'iroq, «Olish», natija) yoki chatda yozgan.
      humanReplied:
        humanTookOver(request) ||
        (await this.humanReplied(request.id, request.aiResumedAt)),
      paused: aiPausedNow(request.aiPausedAt, request.aiResumedAt),
    });
  }

  /**
   * Mijoz xabaridagi raqam yoki raqam TUZATISHI murojaatga — SERVER
   * (`phoneFromMessage`: «76 emas, 77», «uzr, oxiri 77»). Har kiruvchi
   * xabarda (inbox) chaqiriladi — AI jim bo'lsa ham (operator olgan
   * murojaat): ilgari raqam faqat AI javob berganda yangilanardi va
   * tuzatilgan raqam e'tiborsiz qolardi. Qaytaradi: raqam o'zgardimi.
   */
  async syncPhone(requestId: string, text: string | null): Promise<boolean> {
    if (!text?.trim()) return false;
    const request = await this.requests.findOne({
      where: { id: requestId, status: 'pending' },
      select: ['id', 'companyId', 'customerPhone'],
    });
    if (!request) return false;
    const phone = phoneFromMessage(text, request.customerPhone);
    if (!phone) return false;
    try {
      await this.orderRequests.attachPhoneFor(
        request.companyId,
        request.id,
        phone,
        { checkMatch: true },
      );
      return true;
    } catch (err) {
      this.logger.warn(`Instagram: raqam biriktirilmadi — ${String(err)}`);
      return false;
    }
  }

  /** Korxona Instagram AI'ni yoqqanmi (ekranda tugma shunga qarab). */
  async enabled(companyId: string): Promise<boolean> {
    return this.enabledFor(companyId);
  }

  private async enabledFor(companyId: string): Promise<boolean> {
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'instagramAiEnabled'],
    });
    return !!company?.instagramAiEnabled;
  }

  /**
   * Operator (Cleanet'dan yoki Instagram ilovasidan) shu murojaatga yozganmi —
   * «AI'ga qaytarish» bo'lgan bo'lsa, faqat undan keyin yozgani.
   */
  private async humanReplied(
    requestId: string,
    since: Date | null,
  ): Promise<boolean> {
    const n = await this.messages.count({
      where: {
        requestId,
        direction: 'out',
        byAi: false,
        ...(since ? { sentAt: MoreThan(since) } : {}),
      },
    });
    return n > 0;
  }

  /**
   * Shu odam bilan yozishma (hisob + IGSID, oldingi murojaatlari ham) —
   * oxirgi javobimizgacha; undan keyingi mijoz xabarlari — savolning o'zi.
   */
  private async conversationMemory(request: CustomerOrderRequest): Promise<{
    history: { role: 'user' | 'assistant'; text: string }[];
    customerText: string;
    pastChat: string[];
  }> {
    const rows = await this.messages.find({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId!,
        igsid: request.instagramSenderId!,
        sentAt: MoreThan(new Date(Date.now() - MEMORY_DAYS * 86_400_000)),
      },
      order: { sentAt: 'DESC' },
      select: ['id', 'direction', 'text', 'sentAt', 'byAi'],
      take: MEMORY_MESSAGES,
    });
    // Telegram bilan BIR qoida (`buildChatMemory`): oxirgi javobimizgacha —
    // tarix, operator xabari «(Operator)» bilan.
    const { history, customerText } = buildChatMemory(
      rows.map((r) => ({
        ...r,
        text: r.text ? withoutVoiceMark(r.text) : r.text,
        byAi: !!r.byAi,
      })),
      Date.now(),
      await this.otherChannels(request, { from: memoryStart() }),
    );
    // 7 kundan eski — mijozning o'z gaplari (Telegram bilan bir qoida,
    // `pastChatText`): qaytgan odam «yangi» bo'lib qolmasin.
    const now = Date.now();
    const old = await this.messages
      .find({
        where: {
          companyId: request.companyId,
          igAccountId: request.instagramAccountId!,
          igsid: request.instagramSenderId!,
          direction: 'in',
          sentAt: Between(
            new Date(now - PAST_CHAT_DAYS * 86_400_000),
            new Date(now - MEMORY_DAYS * 86_400_000),
          ),
        },
        order: { sentAt: 'DESC' },
        select: ['id', 'text', 'sentAt'],
        take: PAST_CHAT_LINES * 3,
      })
      .catch(() => []);
    return {
      history,
      customerText,
      pastChat: pastChatText(
        [
          ...old,
          ...(await this.otherChannels(request, {
            from: new Date(now - PAST_CHAT_DAYS * 86_400_000),
            to: memoryStart(now),
            onlyCustomer: true,
          })),
        ].map((r) => ({
          sentAt: r.sentAt,
          text: r.text ? withoutVoiceMark(r.text) : r.text,
        })),
      ),
    };
  }

  /** Shu odam botda va Kabinetda yozgani — faqat tasdiqlangan mijozda. */
  private otherChannels(
    request: CustomerOrderRequest,
    range: Parameters<typeof otherChannelRows>[4],
  ): Promise<ChatMemoryRow[]> {
    if (!request.customerId || request.customerMatchCheck)
      return Promise.resolve([]);
    return otherChannelRows(
      this.messages.manager,
      request.companyId,
      request.customerId,
      {
        igAccountId: request.instagramAccountId!,
        igsid: request.instagramSenderId!,
      },
      range,
    ).catch((err) => {
      this.logger.warn(`AI xotirasi: boshqa kanal o'qilmadi — ${String(err)}`);
      return [];
    });
  }

  /** Operator so'ragan qoralama — bot bilan bir qoida (`operatorDraft`). */
  async draft(request: CustomerOrderRequest) {
    if (!(await this.enabled(request.companyId))) {
      return { text: null, reason: 'off' as const };
    }
    const { pending } = await this.pendingOf(request.id);
    const memory = await this.conversationMemory(request);
    const customer = await this.confirmedCustomer(request);
    return this.replies.operatorDraft({
      companyId: request.companyId,
      chatId: chatIdOf(request.instagramAccountId!, request.instagramSenderId!),
      customer,
      talk: {
        ...memory,
        channel: 'instagram',
        identityPending: request.customerMatchCheck,
        phone: customer?.phoneNumber ?? request.customerPhone ?? null,
        pending: pending
          .map((r) => withoutVoiceMark(r.text?.trim() ?? ''))
          .filter(Boolean)
          .join('\n'),
      },
    });
  }

  /**
   * Shaxsiy ma'lumoti (qarz, buyurtma, bonus) aytilishi mumkin bo'lgan odam.
   * Yozilgan raqam bazadagi boshqa odamga tushib, «Shu odammi?» hali
   * tasdiqlanmagan bo'lsa — hech kim: Instagram'da raqamni istalgan kishi
   * yozishi mumkin (botda esa Telegram o'zi tasdiqlagan kontakt).
   */
  private async confirmedCustomer(
    request: CustomerOrderRequest,
  ): Promise<Customer | null> {
    if (!request.customerId || request.customerMatchCheck) return null;
    return this.customers.findOne({
      where: { id: request.customerId, companyId: request.companyId },
    });
  }

  private async lastOutText(requestId: string): Promise<string | null> {
    const row = await this.messages.findOne({
      where: { requestId, direction: 'out' },
      order: { sentAt: 'DESC' },
      select: ['id', 'text'],
    });
    return row?.text?.trim() ?? null;
  }

  /** Operator shu murojaatda yozgan oxirgi 3 xabar (AI'ga qaytarilgan suhbat). */
  private async operatorSaid(requestId: string): Promise<string[]> {
    const rows = await this.messages.find({
      where: { requestId, direction: 'out', byAi: false },
      order: { sentAt: 'DESC' },
      select: ['id', 'text'],
      take: 3,
    });
    return rows
      .reverse()
      .map((r) => r.text?.trim().slice(0, 300))
      .filter((t): t is string => !!t);
  }

  /**
   * Operator AI'ni to'xtatdi yoki suhbatni AI'ga qaytardi. Qaytarishda «Operator
   * kerak» belgisi olinadi (operator ko'rib chiqdi) va javobsiz turgan mijoz
   * xabari bo'lsa AI darhol javob beradi.
   */
  async setMode(request: CustomerOrderRequest, active: boolean): Promise<void> {
    const now = new Date();
    await this.requests.update(
      { id: request.id },
      active
        ? { aiResumedAt: now, aiHandoffAt: null, aiHandoffReason: null }
        : { aiPausedAt: now },
    );
    if (active) this.schedule(request.id);
  }

  /** Oxirgi javobimizdan keyingi mijoz xabarlari — bitta matn. */
  /** Murojaat yozishmasi: javobsiz xabarlar va undan oldin suhbat bo'lganmi. */
  private async pendingOf(requestId: string) {
    const rows = await this.messages.find({
      where: { requestId },
      order: { sentAt: 'ASC' },
      select: ['id', 'direction', 'text', 'sentAt', 'attachments'],
      take: 200,
    });
    return pendingRows(rows);
  }

  /**
   * Javobsiz ovoz va rasmlarni matnga aylantirib, o'sha qatorga yozadi —
   * keyin ular oddiy xabar (xotira, operator ekrani). O'qilmagani
   * o'zgarmaydi.
   */
  private async readMedia(
    request: CustomerOrderRequest,
    rows: InstagramMessage[],
  ): Promise<void> {
    const voices = rows
      .map((r) => ({ row: r, url: voiceUrlOf(r) }))
      .filter((v): v is { row: InstagramMessage; url: string } => !!v.url)
      .slice(-3);
    const photos = rows
      .map((r) => ({ row: r, url: photoUrlOf(r) }))
      .filter((v): v is { row: InstagramMessage; url: string } => !!v.url)
      .slice(-3);
    if (!voices.length && !photos.length) return;
    const token = await this.tokenFor(request);
    const typing = token ? this.keepTyping(token, request) : null;
    this.thinking.add(request.id);
    try {
      const from = {
        companyId: request.companyId,
        chatId: chatIdOf(
          request.instagramAccountId!,
          request.instagramSenderId!,
        ),
        customerId: request.customerId,
        channel: 'instagram' as const,
      };
      await Promise.all([
        ...photos.map(async ({ row, url }) => {
          const seen = await this.bridge.look({
            ...from,
            load: () => this.graph.downloadMedia(url, CUSTOMER_PHOTO_MAX_BYTES),
          });
          if (!seen) return;
          row.text = photoChatText(seen, row.text);
          await this.messages.update({ id: row.id }, { text: row.text });
        }),
        ...voices.map(async ({ row, url }) => {
          const heard = await this.bridge.hear({
            ...from,
            mimeType: 'audio/mp4',
            locale: 'uz',
            load: () => this.graph.downloadMedia(url, CUSTOMER_VOICE_MAX_BYTES),
          });
          if (!heard) return;
          row.text = voiceChatText(heard);
          await this.messages.update({ id: row.id }, { text: row.text });
        }),
      ]);
    } finally {
      this.thinking.delete(request.id);
      if (typing) clearInterval(typing);
    }
  }

  /**
   * AI ko'ra / eshita olmaydigan xabar (rasm, video, tushunarsiz ovoz) suhbat
   * O'RTASIDA keldi. Ilgari AI jim turardi va `handlesAlone` tufayli
   * operatorga ham xabar bormasdi — mijoz ikki tomondan javobsiz qolardi
   * (2026-12-25). Birinchi xabar bo'lsa «yangi murojaat» xabari ketgan.
   */
  private async forwardMedia(
    request: CustomerOrderRequest,
    talked: boolean,
  ): Promise<void> {
    if (talked) await this.handOff(request, 'operator');
    await this.claimLead(request, 'human', '');
    const { history } = await this.conversationMemory(request);
    const said = history
      .filter((h) => h.role === 'user')
      .map((h) => h.text)
      .pop();
    const hold = holdingMessage(langOf(said ?? ''));
    if ((await this.lastOutText(request.id)) !== hold) {
      await this.send(request, hold);
    }
  }

  /** Jim qolgan mijozga eslatma (`LeadNudgeService`) — AI xabari sifatida. */
  sendNudge(request: CustomerOrderRequest, text: string): Promise<boolean> {
    return this.send(request, text);
  }

  private async send(
    request: CustomerOrderRequest,
    text: string,
    at?: Date,
  ): Promise<boolean> {
    const account = await this.accounts.findOne({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId!,
        disconnectedAt: IsNull(),
      },
      select: ['id', 'accessToken'],
    });
    const token = this.platform.openValue(account?.accessToken);
    if (!account || !token) return false;
    const key = `${request.instagramAccountId}:${request.instagramSenderId}`;
    this.sentEchoes.set(key, [
      ...(this.sentEchoes.get(key) ?? []),
      { text: text.trim(), at: Date.now() },
    ]);
    let mid: string | null;
    try {
      mid = await this.graph.sendText(
        token,
        request.instagramAccountId!,
        request.instagramSenderId!,
        text,
      );
    } catch (err) {
      this.logger.warn(`Instagram AI: javob yuborilmadi — ${String(err)}`);
      return false;
    }
    if (mid) {
      // Echo bizdan oldin kelgan bo'lsa ham — qator AI'niki bo'lib qoladi.
      await this.messages.query(
        `INSERT INTO instagram_messages
           (company_id, mid, ig_account_id, igsid, direction, text, attachments,
            sent_at, request_id, by_ai)
         VALUES ($1, $2, $3, $4, 'out', $5, '[]'::jsonb, $7, $6, true)
         ON CONFLICT (mid) DO UPDATE
           SET by_ai = true, request_id = EXCLUDED.request_id`,
        [
          request.companyId,
          mid,
          request.instagramAccountId,
          request.instagramSenderId,
          text,
          request.id,
          // Ilova soati (bazaniki emas): mijoz xabarlari vaqti ham shu
          // tomondan keladi — soat farqida javob mijoz xabaridan keyin
          // turib qolib, keyingi savol «javob berilgan» bo'lib ko'rinardi.
          at ?? new Date(),
        ],
      );
    }
    return true;
  }

  /**
   * Mijoz aytgani murojaat maydonlariga — faqat BO'SH maydonga (operator
   * yozganini AI bosmaydi). Qoralama server tekshiruvidan o'tgan
   * (`judgeOrderPrefill`: xizmat katalogda, manzil mijoz matnida).
   */
  private async applyPrefill(
    request: CustomerOrderRequest,
    answer: CustomerAiReply,
    facts: CustomerBotAiFacts,
    /** Mijozning shu javobga sabab bo'lgan xabar(lar)i. */
    question: string,
  ): Promise<void> {
    const o = answer.order;
    if (!o) return;
    const patch: Partial<CustomerOrderRequest> = {};
    if (o.serviceIds.length && !request.services?.length) {
      patch.services = o.serviceIds
        .map((id): OrderRequestService | null => {
          const s = facts.services.find((x) => x.id === id);
          return s
            ? {
                id,
                name: s.name,
                ...requestAddonFields(id, s.addons, o.addons),
              }
            : null;
        })
        .filter((x): x is OrderRequestService => !!x);
    }
    if (o.addressText && !request.addressText)
      patch.addressText = o.addressText;
    // Bo'sh kun to'ldiriladi; yozilgan kun faqat mijoz oxirgi xabarida
    // BOSHQA kunni aniq aytganda almashadi («yaxshisi ertaga»).
    if (
      o.when !== 'agree' &&
      o.when !== request.preferredWhen &&
      (request.preferredWhen === 'agree' || dayNamedIn(question) === o.when)
    ) {
      patch.preferredWhen = o.when;
      // «Ertaga» — murojaat ochilgan kundan emas, HOZIRDAN.
      patch.preferredOn = businessDateKey(
        new Date(Date.now() + (o.when === 'tomorrow' ? 86_400_000 : 0)),
      );
      patch.preferredTime = null;
    }
    if (o.mode && !request.fulfillmentMode) patch.fulfillmentMode = o.mode;
    if (Object.keys(patch).length) {
      await this.requests.update({ id: request.id }, patch);
    }
  }

  /**
   * «Operator kerak» belgisi — bir marta (atomar), operatorlarga xabar.
   * Qaytaradi: belgi SHU chaqiruvda qo'yildimi.
   */
  private async handOff(
    request: CustomerOrderRequest,
    reason: InstagramAiHandoffReason,
  ): Promise<boolean> {
    const res = await this.requests.update(
      { id: request.id, aiHandoffAt: IsNull() },
      { aiHandoffAt: new Date(), aiHandoffReason: reason },
    );
    if (!res.affected) return false;
    try {
      // Mas'ul bor — faqat unga (hamma operator emas: kim javob berishi aniq).
      const { doers } = await this.recipients.forLead(
        request.companyId,
        request.ownerId,
      );
      if (!doers.length) return true;
      const customer =
        request.customerName ??
        (request.instagramUsername ? `@${request.instagramUsername}` : null);
      const reasonUz =
        reason === 'operator'
          ? "mijoz odam so'radi yoki savolni AI bilmaydi"
          : reason === 'limit'
            ? 'AI kunlik chegarasi tugadi'
            : 'AI javob bera olmadi';
      await this.notifications.deliver(
        request.companyId,
        doers.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.TASK,
          type: 'instagram_ai_handoff',
          title: 'Instagram: AI suhbatni operatorga o‘tkazdi',
          body: [customer ? `Mijoz: ${customer}` : null, `Sabab: ${reasonUz}`]
            .filter(Boolean)
            .join(' · '),
          data: {
            requestId: request.id,
            url: `/order-requests?id=${request.id}`,
            msg: 'instagram_ai_handoff',
            reason,
            ...(customer ? { customerName: customer } : {}),
          },
        })),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(
        `Instagram AI: operator xabari ketmadi — ${String(err)}`,
      );
    }
    return true;
  }
}

/** Postgres'da TypeORM `… RETURNING` natijasi `[qatorlar, soni]` bo'lishi mumkin. */
function rowsOf(res: unknown): unknown[] {
  if (Array.isArray(res) && Array.isArray(res[0])) return res[0] as unknown[];
  return Array.isArray(res) ? res : [];
}

/** Murojaatda yig'ilgan narsa — AI qayta so'ramasin. */
function requestSummaryOf(r: CustomerOrderRequest): string | null {
  const parts = [
    r.services?.length
      ? `xizmat: ${r.services.map((s) => s.name).join(', ')}`
      : null,
    r.fulfillmentMode
      ? `turi: ${r.fulfillmentMode === 'on_site' ? 'joyida yuvish' : 'olib ketib yuvish'}`
      : null,
    r.addressText ? `manzil: ${r.addressText}` : null,
    r.preferredWhen === 'today'
      ? 'kun: bugun'
      : r.preferredWhen === 'tomorrow'
        ? 'kun: ertaga'
        : null,
    r.customerPhone ? `telefon: ${r.customerPhone}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join('; ') : null;
}

/** Shablon tili — AI javobi bilan BIR qoida (`detectReplyLang`: rus, o'zbek lotin/kirill). */
function langOf(text: string): 'uz' | 'ru' | 'uz-cyrl' {
  const lang = detectReplyLang(text);
  return lang === 'ru' ? 'ru' : lang === 'uz-cyrl' ? 'uz-cyrl' : 'uz';
}

/** AI jurnalidagi suhbat kaliti (Telegram chat id bilan to'qnashmaydi). */
export function chatIdOf(igAccountId: string, igsid: string): string {
  return `ig:${igAccountId}:${igsid}`.slice(0, 64);
}

/** Instagram chegarasi baytda — oxiridan kesiladi (so'z o'rtasida emas). */
function fitBytes(text: string): string {
  if (Buffer.byteLength(text, 'utf8') <= INSTAGRAM_TEXT_MAX_BYTES) return text;
  let out = text;
  while (Buffer.byteLength(`${out}…`, 'utf8') > INSTAGRAM_TEXT_MAX_BYTES) {
    const cut = out.lastIndexOf(' ');
    out = cut > 0 ? out.slice(0, cut) : out.slice(0, -1);
  }
  return `${out}…`;
}
