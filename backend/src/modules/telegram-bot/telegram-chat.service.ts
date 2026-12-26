import {
  operatorToldIn,
  orderWaysSaid,
  withoutButtonHints,
} from './button-hints';
import { replyChatId } from '../order-requests/lead-merge';
import {
  chatAuthors,
  replySignature,
} from '../../common/utils/staff-signature.util';
import {
  mediaHeaders,
  mediaOfExtra,
  TG_FILE_MAX,
  type ChatMedia,
} from './telegram-media-view';
import {
  detectReplyLang,
  isKabinetChat,
  KABINET_CHAT_PREFIX,
} from '../customer-bot-ai/customer-bot-ai-rules';
import { withoutPhotoNote } from '../customer-bot-ai/customer-photo-rules';
import { withoutVoiceMark } from './telegram-media';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, MoreThan, Repository } from 'typeorm';
import { NotificationCategory } from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { aiPausedNow, humanTookOver } from '../meta/instagram-ai-rules';
import {
  memoryStart,
  otherChannelRows,
} from '../customer-bot-ai/person-memory';
import { CustomerBotRequestService } from './customer-bot-request.service';
import {
  CHAT_MEMORY_DAYS,
  PAST_CHAT_DAYS,
  PAST_CHAT_LINES,
  pastChatText,
  CHAT_MEMORY_MESSAGES,
  buildChatMemory,
} from '../customer-bot-ai/customer-bot-ai-rules';

/** Telegram xabari chegarasi (4096) — xavfsizlik zaxirasi bilan. */
export const TELEGRAM_REPLY_MAX = 3500;
/** «Mijoz yozdi» xabari bitta murojaatga shuncha daqiqada ko'pi bilan bir marta. */
const NOTIFY_EVERY_MINUTES = 10;

/**
 * Korxona botidagi mijoz bilan YOZISHMA (2026-11-20): mijozning erkin matni,
 * AI javobi va operatorning Cleanet'dan yozgan javobi `telegram_chat_messages`
 * ga tushadi va «Murojaatlar» da suhbat bo'lib ko'rinadi.
 *
 * Qoida Instagram bilan BIR XIL: operator javob yozsa yoki «AI'ni to'xtatish»
 * ni bossa, shu murojaatda AI jim bo'ladi — mijoz yozsa javobni operator
 * beradi (xabar ketadi); «AI'ga qaytarish» bilan qaytadi. Telegram'da 24
 * soatlik oyna YO'Q: mijoz botni ishga tushirgan bo'lsa, istalgan vaqtda yozish
 * mumkin (botni bloklagan bo'lsa Telegram rad etadi va sababi aytiladi).
 */
/** Ikki yo'l shuncha oxirgi gapda aytilgan bo'lsa qayta to'liq aytilmaydi. */
const ORDER_WAY_TURNS = 8;
const OPERATOR_TOLD_TURNS = 4;

@Injectable()
export class TelegramChatService {
  private readonly logger = new Logger(TelegramChatService.name);

  constructor(
    @InjectRepository(TelegramChatMessage)
    private readonly messages: Repository<TelegramChatMessage>,
    @InjectRepository(CustomerOrderRequest)
    private readonly requests: Repository<CustomerOrderRequest>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(NotificationReminder)
    private readonly reminders: Repository<NotificationReminder>,
    private readonly tenant: TenantService,
    private readonly botRequests: CustomerBotRequestService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /**
   * Chatdagi ochiq murojaat (eng yangisi); chatda bo'lmasa — shu ODAMNIKI.
   * Bitta odam brauzerdagi Kabinetda ham, Telegram'da ham yozadi, murojaatda
   * esa bitta chat: faqat chat bo'yicha qidirilganda ikkinchi joydan kelgan
   * xabar hech qaysi murojaatga tushmas, operator uni ko'rmasdi (2026-12-25).
   */
  private async openRequest(companyId: string, chatId: string) {
    const own = await this.requests.findOne({
      where: { companyId, chatId, status: 'pending' },
      order: { createdAt: 'DESC' },
    });
    if (own) return own;
    const customerId = isKabinetChat(chatId)
      ? chatId.slice(KABINET_CHAT_PREFIX.length)
      : (
          await this.requests.manager.findOne(Customer, {
            where: { companyId, telegramChatId: chatId },
            select: ['id'],
          })
        )?.id;
    if (!customerId) return null;
    const open = await this.requests.findOne({
      where: { companyId, customerId, status: 'pending' },
      order: { createdAt: 'DESC' },
    });
    // Operator javob yoza oladigan joy — haqiqiy Telegram chati; Kabinet
    // kaliti faqat hech qanday chat bo'lmaganda qo'yiladi.
    if (open && (!open.chatId || !isKabinetChat(chatId))) {
      await this.requests.update({ id: open.id }, { chatId });
      open.chatId = chatId;
    }
    return open;
  }

  /** Murojaatning butun yozishmasi: chati bo'yicha va boshqa chatdan biriktirilgani. */
  private messagesOf(
    request: Pick<CustomerOrderRequest, 'id' | 'companyId' | 'chatId'>,
  ) {
    return [
      { companyId: request.companyId, chatId: request.chatId! },
      { companyId: request.companyId, requestId: request.id },
    ];
  }

  /**
   * Mijoz botda erkin matn yozdi: xabar yozishmaga yoziladi (ochiq murojaat
   * bo'lsa — unga). Murojaat bu yerda OCHILMAYDI: AI javobidan keyin, sotuv
   * qiziqishi yoki odam kerak bo'lsagina (`ensureLead`, `leadNeedOf`).
   * Natija — shu murojaatda javobni operator beradimi (AI jim) yoki yo'q.
   */
  async inbound(input: {
    companyId: string;
    chatId: string;
    text: string;
    customer: Customer | null;
    /** Rasm, ovoz, video — operator ochishi uchun (`file_id`). */
    media?: ChatMedia | null;
  }): Promise<{ requestId: string | null; operatorHandles: boolean }> {
    const request = await this.openRequest(input.companyId, input.chatId);
    await this.messages.save(
      this.messages.create({
        companyId: input.companyId,
        chatId: input.chatId,
        direction: 'in',
        text: input.text.slice(0, 4000),
        sentAt: new Date(),
        requestId: request?.id ?? null,
        extra: input.media ? { media: input.media } : null,
      }),
    );
    if (!request) return { requestId: null, operatorHandles: false };
    return {
      requestId: request.id,
      operatorHandles: await this.operatorHandles(request),
    };
  }

  /**
   * Murojaat kerak (sotuv qiziqishi yoki odam kerak) — ochiq bo'lsa o'sha,
   * bo'lmasa ochiladi (`ensureChatRequest`, mijozning ochiq murojaati ham
   * hisobga olinadi). Shu chatning murojaatsiz yozishmasi (7 kun) unga
   * biriktiriladi — operator suhbatni boshidan ko'rsin.
   */
  async ensureLead(input: {
    companyId: string;
    chatId: string;
    customer: Customer | null;
  }): Promise<string | null> {
    await this.botRequests.ensureChatRequest(input);
    const request = await this.openRequest(input.companyId, input.chatId);
    if (!request) return null;
    await this.messages.query(
      `UPDATE telegram_chat_messages SET request_id = $3
        WHERE company_id = $1 AND chat_id = $2 AND request_id IS NULL
          -- Haydovchi AI orqali yozgan gap «suhbatni operator olgan» sanalmasin.
          AND sent_by_id IS NULL
          AND sent_at > now() - interval '7 days'`,
      [input.companyId, input.chatId, request.id],
    );
    return request.id;
  }

  /**
   * AI yangi mijoz bilan gaplasha boshladi — ishni qiladiganlarga, JIM
   * (egasi, 2026-12-27): ilgari operator bunday suhbat borligini faqat AI
   * topshirganda bilardi. Bitta qator yangilanib turadi, telefonga bormaydi.
   */
  async notifyAiStarted(
    companyId: string,
    requestId: string,
    question: string,
  ): Promise<void> {
    const request = await this.requests.findOne({
      where: { id: requestId, companyId },
      relations: ['customer'],
    });
    // Odamning eski murojaatiga qo'shilgan bo'lsa — yangi mijoz emas.
    if (!request || request.ownerId || request.source !== 'bot_chat') return;
    if (Date.now() - request.createdAt.getTime() > 5 * 60_000) return;
    const { doers } = await this.recipients.forLead(companyId, null);
    const customer =
      (request.customer?.nameUnknown ? null : request.customer?.fullName) ??
      request.customerName ??
      'Telegram mehmoni';
    const text = question.slice(0, 140);
    await this.notifications.deliver(
      companyId,
      doers.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'ai_lead_started',
        shared: true,
        quiet: true,
        repeatKey: 'ai_lead_started',
        repeatFor: 'all' as const,
        title: 'AI yangi mijoz bilan gaplashyapti',
        body: [`Mijoz: ${customer}`, text ? `Savol: ${text}` : null]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'ai_lead_started',
          requestId,
          url: `/order-requests?scope=all&id=${requestId}`,
          customerName: customer,
          ...(text ? { text } : {}),
        },
      })),
      [],
      null,
    );
  }

  /** AI (yoki bot shabloni) javobi — suhbatda ko'rinsin. */
  async outboundAi(
    companyId: string,
    chatId: string,
    html: string,
    /**
     * Javob QAYSI paytgacha bo'lgan xabarlarga — yozishma o'qilgan payt.
     * Model o'ylayotganda kelgan xabar javobdan KEYIN turadi va javobsiz
     * qoladi (keyingi javob unga beriladi); hozirgi vaqt yozilsa u javobdan
     * oldinga tushib, «javob berilgan» bo'lib yo'qolardi.
     */
    at?: Date,
    /** Kabinet: javob ostidagi tugmalar (`TelegramChatMessage.extra`). */
    extra?: Record<string, unknown> | null,
  ): Promise<string | null> {
    const text = htmlToText(html);
    if (!text) return null;
    const request = await this.openRequest(companyId, chatId);
    const saved = await this.messages.save(
      this.messages.create({
        companyId,
        chatId,
        direction: 'out',
        text: text.slice(0, 4000),
        sentAt: at ?? new Date(),
        requestId: request?.id ?? null,
        byAi: true,
        extra: extra ?? null,
      }),
    );
    return saved.id;
  }

  /**
   * Operator suhbatni olib boryaptimi: AI'ga qaytarilgandan keyin operator
   * yozgan yoki AI qo'lda to'xtatilgan.
   */
  async operatorHandles(request: CustomerOrderRequest): Promise<boolean> {
    if (aiPausedNow(request.aiPausedAt, request.aiResumedAt)) return true;
    // Murojaatni odam olgan (qo'ng'iroq, «Olish», natija) — AI jim.
    if (humanTookOver(request)) return true;
    const n = await this.messages.count({
      where: {
        requestId: request.id,
        direction: 'out',
        byAi: false,
        ...(request.aiResumedAt
          ? { sentAt: MoreThan(request.aiResumedAt) }
          : {}),
      },
    });
    return n > 0;
  }

  /**
   * AI javob bermaydigan holatda mijoz yozdi — shu murojaat bilan ishlayotgan
   * odamga (bo'lmasa operatorlarga, ular yo'q bo'lsa rahbar va menejerga)
   * xabar; murojaatga 10 daqiqada bir marta.
   */
  async notifyOperator(
    companyId: string,
    requestId: string,
    text: string,
  ): Promise<boolean> {
    const bucket = Math.floor(Date.now() / (NOTIFY_EVERY_MINUTES * 60_000));
    try {
      await this.reminders.insert({
        companyId,
        reminderKey: `tgMsg:${requestId}:${bucket}`,
      });
    } catch {
      return false;
    }
    const request = await this.requests.findOne({
      where: { id: requestId, companyId },
      relations: ['customer'],
    });
    if (!request) return false;
    // Mas'ul bor — faqat unga (`forLead` — murojaat xabarlari uchun bitta qoida).
    const { doers: to } = await this.recipients.forLead(
      companyId,
      request.ownerId,
    );
    const customer = request.customer?.fullName ?? request.customerName ?? null;
    const short = text.slice(0, 140);
    const base = {
      category: NotificationCategory.TASK,
      type: 'telegram_message',
      title: 'Telegram: mijoz yozdi',
      body: [customer ? `Mijoz: ${customer}` : null, `Xabar: ${short}`]
        .filter(Boolean)
        .join(' · '),
      data: {
        requestId,
        url: `/order-requests?view=waiting&id=${requestId}`,
        msg: 'telegram_message',
        ...(customer ? { customerName: customer } : {}),
        text: short,
      },
    } satisfies Omit<RoutedNotification, 'recipientId'>;
    try {
      await this.notifications.deliver(
        companyId,
        to.map((recipientId) => ({ recipientId, ...base })),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(
        `Telegram xabari bildirishnomasi ketmadi: ${String(err)}`,
      );
    }
    return true;
  }

  /**
   * AI xotirasi — shu chatning yozishmasidan (7 kun, 20 xabar), operator
   * xabarlari ham (`buildChatMemory`). Yozishma bo'lmasa (eski chat) —
   * `null`: AI o'z jurnalidan eslaydi.
   */
  async aiMemory(
    companyId: string,
    chatId: string,
    /** Mijoz ma'lum — boshqa kanalda yozgani ham (`otherChannelRows`). */
    customerId: string | null = null,
  ) {
    const rows = await this.messages.find({
      where: {
        companyId,
        chatId,
        sentAt: MoreThan(new Date(Date.now() - CHAT_MEMORY_DAYS * 86_400_000)),
      },
      order: { sentAt: 'DESC' },
      select: ['id', 'direction', 'text', 'sentAt', 'byAi'],
      take: CHAT_MEMORY_MESSAGES,
    });
    if (!rows.length) return null;
    const others = customerId
      ? await otherChannelRows(
          this.messages.manager,
          companyId,
          customerId,
          { chatId },
          { from: memoryStart() },
        ).catch((err) => {
          this.logger.warn(
            `AI xotirasi: boshqa kanal o'qilmadi — ${String(err)}`,
          );
          return [];
        })
      : [];
    const memory = buildChatMemory(
      rows.map((r) => ({ ...r, text: withoutVoiceMark(r.text) })),
      Date.now(),
      others,
    );
    // Tugma izohlari — tizim gapi: model ko'rsa o'z gapi deb takrorlaydi.
    return {
      ...memory,
      orderWaySaid: memory.history
        .slice(-ORDER_WAY_TURNS)
        .some((h) => h.role === 'assistant' && orderWaysSaid(h.text)),
      operatorTold: memory.history
        .slice(-OPERATOR_TOLD_TURNS)
        .some((h) => h.role === 'assistant' && operatorToldIn(h.text)),
      history: memory.history.map((h) =>
        h.role === 'assistant'
          ? { ...h, text: withoutButtonHints(h.text) || h.text }
          : h,
      ),
    };
  }

  /**
   * 7 kundan eski yozishmadan mijozning o'z gaplari (90 kungacha) — AI
   * qaytgan odamni eslasin (`pastChatText`). Xotira (`aiMemory`) 7 kun:
   * ikki haftadan keyin yozgan mijoz butunlay «yangi» bo'lib qolardi.
   */
  async pastChat(
    companyId: string,
    chatId: string,
    customerId: string | null = null,
  ): Promise<string[]> {
    const now = Date.now();
    const rows = await this.messages.find({
      where: {
        companyId,
        chatId,
        direction: 'in',
        sentAt: Between(
          new Date(now - PAST_CHAT_DAYS * 86_400_000),
          new Date(now - CHAT_MEMORY_DAYS * 86_400_000),
        ),
      },
      order: { sentAt: 'DESC' },
      select: ['id', 'text', 'sentAt'],
      take: PAST_CHAT_LINES * 3,
    });
    const others = customerId
      ? await otherChannelRows(
          this.messages.manager,
          companyId,
          customerId,
          { chatId },
          {
            from: new Date(now - PAST_CHAT_DAYS * 86_400_000),
            to: memoryStart(now),
            onlyCustomer: true,
          },
        ).catch(() => [])
      : [];
    return pastChatText(
      [...rows, ...others].map((r) => ({
        sentAt: r.sentAt,
        text: withoutPhotoNote(withoutVoiceMark(r.text ?? '')),
      })),
    );
  }

  /**
   * AI suhbatni operatorga o'tkazdi (mijoz odam so'radi, chegirma, shikoyat,
   * AI javob bera olmadi, chegara) — murojaatda BELGI va mas'ulga xabar.
   * Ilgari Telegram'da AI «operator aniqlab beradi» deb javob berar-u,
   * hech kimga xabar bormasdi va murojaat «AI gaplashyapti» da qolardi —
   * chegirma so'ragan (sotib olishga eng yaqin) mijoz yo'qolardi.
   * Belgi bir marta (atomar); `operator` — `failed`/`limit` ustidan ham yoziladi.
   */
  async handOff(
    companyId: string,
    requestId: string,
    reason: 'operator' | 'failed' | 'limit',
    question: string,
  ): Promise<boolean> {
    const res = await this.requests
      .createQueryBuilder()
      .update()
      .set({ aiHandoffAt: () => 'now()', aiHandoffReason: reason })
      .where('id = :id AND company_id = :companyId AND status = :status', {
        id: requestId,
        companyId,
        status: 'pending',
      })
      .andWhere(
        reason === 'operator'
          ? "(ai_handoff_at IS NULL OR ai_handoff_reason <> 'operator')"
          : 'ai_handoff_at IS NULL',
      )
      .execute();
    if (!res.affected) return false;
    try {
      const request = await this.requests.findOne({
        where: { id: requestId, companyId },
        relations: ['customer'],
      });
      if (!request) return true;
      const { doers } = await this.recipients.forLead(
        companyId,
        request.ownerId,
      );
      if (!doers.length) return true;
      const customer =
        request.customer?.fullName ?? request.customerName ?? null;
      const short = question.slice(0, 140);
      const reasonUz =
        reason === 'operator'
          ? "mijoz odam so'radi yoki savolni AI hal qila olmaydi"
          : reason === 'limit'
            ? 'AI kunlik chegarasi tugadi'
            : 'AI javob bera olmadi';
      await this.notifications.deliver(
        companyId,
        doers.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.TASK,
          type: 'bot_ai_handoff',
          title: 'Telegram: AI suhbatni operatorga o‘tkazdi',
          body: [
            customer ? `Mijoz: ${customer}` : null,
            `Sabab: ${reasonUz}`,
            short ? `Savol: ${short}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          data: {
            requestId,
            url: `/order-requests?id=${requestId}`,
            msg: 'bot_ai_handoff',
            reason,
            ...(customer ? { customerName: customer } : {}),
            ...(short ? { text: short } : {}),
          },
        })),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(`Bot AI: operator xabari ketmadi — ${String(err)}`);
    }
    return true;
  }

  /** AI yana javob bera boshladi — «javob bera olmadi / chegara» belgisi eskirdi. */
  async clearAiFailure(requestId: string): Promise<void> {
    await this.requests
      .createQueryBuilder()
      .update()
      .set({ aiHandoffAt: null, aiHandoffReason: null })
      .where("id = :id AND ai_handoff_reason IN ('failed', 'limit')", {
        id: requestId,
      })
      .execute();
  }

  /** Operator shu murojaatga oxirgi daqiqalarda yozganmi (jonli suhbat). */
  async operatorWroteRecently(requestId: string): Promise<boolean> {
    const n = await this.messages.count({
      where: {
        requestId,
        direction: 'out',
        byAi: false,
        sentAt: MoreThan(new Date(Date.now() - NOTIFY_EVERY_MINUTES * 60_000)),
      },
    });
    return n > 0;
  }

  // ─── «Murojaatlar» ekrani ───────────────────────────────────────

  /**
   * Murojaat va javob yoziladigan chat. Murojaat telefondan yoki Instagram'dan
   * ochilgan bo'lsa ham, mijoz botga ulangan bo'lsa — o'sha chat (`linked`):
   * ilgari operator faqat qo'ng'iroq qila olardi (2026-12-25).
   */
  private async requestOf(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const request = await this.requests.findOne({
      where: { id, companyId },
      relations: ['customer'],
    });
    const chatId = request ? replyChatId(request) : null;
    if (!request || !chatId)
      throw new NotFoundException('Telegram murojaati topilmadi');
    const linked = !request.chatId;
    request.chatId = chatId;
    return Object.assign(request, { linked });
  }

  /** AI qoralamasi uchun: ochiq bot suhbati va uning mijozi. */
  async openChat(id: string) {
    const { companyId, chatId } = await this.requestOf(id);
    const request = await this.requests.findOne({
      where: { id, companyId },
      relations: ['customer'],
    });
    if (request?.status !== 'pending') {
      throw new BadRequestException('Murojaat yopilgan');
    }
    return { companyId, chatId: chatId!, customer: request.customer ?? null };
  }

  /** Suhbat va AI holati (ekran). */
  async thread(id: string) {
    const request = await this.requestOf(id);
    const rows = await this.messages.find({
      where: this.messagesOf(request),
      order: { sentAt: 'ASC' },
      take: 300,
    });
    const company = await this.companies.findOne({
      where: { id: request.companyId },
      select: [
        'id',
        'telegramBotToken',
        'telegramBotUsername',
        'aiEnabled',
        'customerBotSettings',
      ],
    });
    // Chat hali murojaatniki emas (mijoz bu yerda yozmagan) — AI ham jim.
    const aiAvailable =
      !request.linked &&
      company?.aiEnabled !== false &&
      !!(company?.customerBotSettings as { ai?: { enabled?: boolean } } | null)
        ?.ai?.enabled;
    // Brauzerdagi Kabinet suhbati — Telegram'ga yuborib bo'lmaydi, operator
    // qo'ng'iroq qiladi (`KabinetAiChatService`).
    const kabinet = isKabinetChat(request.chatId);
    const authors = await chatAuthors(
      this.requests.manager,
      rows.map((m) => m.sentById),
    );
    return {
      canReply:
        !kabinet &&
        companyHasCustomerBot(company) &&
        request.status === 'pending',
      kabinet,
      aiAvailable,
      aiActive:
        aiAvailable &&
        request.status === 'pending' &&
        !(await this.operatorHandles(request)),
      messages: rows.map((m) => ({
        id: m.id,
        direction: m.direction,
        text: m.text,
        sentAt: m.sentAt.toISOString(),
        byAi: m.byAi,
        sentById: m.sentById,
        sentBy: m.sentById ? (authors.get(m.sentById) ?? null) : null,
        media: publicMedia(m),
      })),
    };
  }

  /**
   * Mijoz yuborgan rasm / ovoz / video — Telegram'dan shu zahoti olinadi.
   * Faqat shu murojaat suhbatidagi xabar: begona korxona yoki boshqa chatning
   * fayli id bilan ochilmaydi.
   */
  async media(id: string, messageId: string) {
    const request = await this.requestOf(id);
    const row = await this.messages.findOne({
      where: this.messagesOf(request).map((w) => ({
        ...w,
        id: messageId,
        direction: 'in' as const,
      })),
    });
    const media = mediaOfExtra(row?.extra ?? null);
    if (!media) throw new NotFoundException('Fayl topilmadi');
    if (media.tooBig) {
      throw new BadRequestException(
        'Fayl 20 MB dan katta — uni Telegram’ning o‘zida oching',
      );
    }
    const company = await this.companies.findOne({
      where: { id: request.companyId },
      select: ['id', 'telegramBotToken', 'telegramBotUsername'],
    });
    const token = company?.telegramBotToken?.trim();
    if (!token) {
      throw new BadRequestException('Korxona boti ulanmagan — fayl ochilmaydi');
    }
    const body = await fetchTelegramFile(token, media.fileId);
    if (!body) {
      throw new NotFoundException(
        'Fayl Telegram’dan olinmadi — birozdan keyin qayta urinib ko‘ring',
      );
    }
    return { body, ...mediaHeaders(media) };
  }

  /** Operator Cleanet'dan javob yozadi — korxona boti orqali. */
  async reply(id: string, rawText: string, userId: string) {
    const text = rawText?.trim() ?? '';
    if (!text) throw new BadRequestException('Xabar bo‘sh');
    if (text.length > TELEGRAM_REPLY_MAX) {
      throw new BadRequestException(
        `Xabar juda uzun (${TELEGRAM_REPLY_MAX} belgigacha)`,
      );
    }
    const request = await this.requestOf(id);
    if (request.status !== 'pending')
      throw new BadRequestException('Murojaat yopilgan');
    if (isKabinetChat(request.chatId)) {
      throw new BadRequestException(
        'Mijoz Kabinetdan (brauzer) yozgan — Telegram orqali javob yetib bormaydi. Qo‘ng‘iroq qiling.',
      );
    }
    const company = await this.companies.findOne({
      where: { id: request.companyId },
      select: ['id', 'telegramBotToken', 'telegramBotUsername'],
    });
    if (!companyHasCustomerBot(company)) {
      throw new BadRequestException(
        'Korxona boti ulanmagan — «Sozlamalar → Mijoz boti»',
      );
    }
    // Mijoz kim yozayotganini bilsin; bazada esa operatorning o'z matni qoladi
    // (AI xotirasi va tez javoblar imzosiz o'qiydi).
    const lastIn = await this.messages.findOne({
      where: {
        companyId: request.companyId,
        chatId: request.chatId!,
        direction: 'in',
      },
      order: { sentAt: 'DESC' },
      select: ['id', 'text'],
    });
    const signature = await replySignature(this.requests.manager, {
      companyId: request.companyId,
      userId,
      lang: detectReplyLang(lastIn?.text ?? '') ?? 'uz-latn',
    });
    const res = await fetch(
      `https://api.telegram.org/bot${company!.telegramBotToken!.trim()}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Oddiy matn — operator yozganini HTML deb o'qimasin; imzo — `entities` bilan qalin.
        body: JSON.stringify({
          chat_id: request.chatId,
          text: signature ? `${signature}\n${text}` : text,
          ...(signature
            ? {
                entities: [
                  { type: 'bold', offset: 0, length: signature.length },
                ],
              }
            : {}),
        }),
      },
    ).catch(() => null);
    if (!res?.ok) {
      const body = (await res?.json().catch(() => null)) as {
        description?: string;
      } | null;
      const blocked = /blocked|deactivated|chat not found/i.test(
        body?.description ?? '',
      );
      throw new BadRequestException(
        blocked
          ? 'Mijoz botni to‘xtatgan — Telegram xabar yetkazmaydi. Qo‘ng‘iroq qiling.'
          : `Telegram yubormadi${body?.description ? `: ${body.description}` : ''}`,
      );
    }
    const now = new Date();
    await this.messages.save(
      this.messages.create({
        companyId: request.companyId,
        chatId: request.chatId!,
        direction: 'out',
        text,
        sentAt: now,
        requestId: request.id,
        sentById: userId,
      }),
    );
    // Operator gaplashdi: «Operator kerak» hal, mas'ul (bo'sh bo'lsa) va
    // birinchi bog'lanish yoziladi.
    await this.requests.update(
      { id: request.id },
      {
        chatId: request.chatId,
        aiHandoffAt: null,
        aiHandoffReason: null,
        ...(request.ownerId ? {} : { ownerId: userId, ownerAt: now }),
        ...(request.firstContactAt
          ? {}
          : {
              firstContactAt: now,
              firstContactById: userId,
              handledById: userId,
            }),
      },
    );
    return this.thread(request.id);
  }

  /** «AI'ni to'xtatish» (`active: false`) yoki «AI'ga qaytarish». */
  async setAiMode(id: string, active: boolean) {
    const request = await this.requestOf(id);
    if (request.status !== 'pending')
      throw new BadRequestException('Murojaat yopilgan');
    const now = new Date();
    await this.requests.update(
      { id: request.id },
      active
        ? { aiResumedAt: now, aiHandoffAt: null, aiHandoffReason: null }
        : { aiPausedAt: now },
    );
    return this.thread(request.id);
  }
}

/** Bot HTML javobi → suhbatdagi oddiy matn. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Ekranga faqat turi va hajmi — `file_id` ko'rsatilmaydi. */
function publicMedia(m: TelegramChatMessage) {
  const media = m.direction === 'in' ? mediaOfExtra(m.extra) : null;
  return media
    ? { kind: media.kind, name: media.name, tooBig: !!media.tooBig }
    : null;
}

/** `getFile` → fayl. Token xato matniga va jurnalga tushmaydi. */
async function fetchTelegramFile(
  token: string,
  fileId: string,
): Promise<Buffer | null> {
  try {
    const signal = AbortSignal.timeout(20_000);
    const meta = (await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
      { signal },
    ).then((r) => r.json())) as { result?: { file_path?: string } };
    const path = meta.result?.file_path;
    if (!path) return null;
    const res = await fetch(
      `https://api.telegram.org/file/bot${token}/${path}`,
      {
        signal,
      },
    );
    if (!res.ok || Number(res.headers.get('content-length')) > TG_FILE_MAX) {
      return null;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}
