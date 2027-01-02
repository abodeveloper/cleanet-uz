import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import {
  CUSTOMER_VOICE_MAX_BYTES,
  CUSTOMER_VOICE_MAX_SECONDS,
} from '../customer-bot-ai/customer-voice-rules';
import type { VoiceMiss } from './telegram-media';
import type { TgMessage } from './telegram.types';
import { Injectable, Logger } from '@nestjs/common';
import { Announcement } from '../../entities/announcement.entity';
import { liveAnnouncementsFor } from '../announcements/announcement-queries';
import { aiAnnouncementLine } from '../announcements/announcement-rules';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Not, Repository } from 'typeorm';
import { OrderLifecycleStatus, OrderType } from '../../common/enums';
import { withoutDots } from '../../common/utils/without-dots.util';
import { customerLeadDays } from '../../common/utils/promise-deadline.util';
import { liveOrderItems } from '../../common/utils/order-items.util';
import { Company } from '../../entities/company.entity';
import type { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import {
  CUSTOMER_SUBMITTED_SOURCES,
  CustomerOrderRequest,
} from '../../entities/customer-order-request.entity';
import { Service } from '../../entities/service.entity';
import { CompanyOnlinePayService } from '../rahmat/company-online-pay.service';
import {
  aboutText,
  cleanQuestion,
  experienceOf,
  tashkentWhenText,
  isExistingCustomer,
  tashkentNowText,
  estimateCalc,
  estimateSaid,
  inScript,
  estimateTotalText,
  kabinetActionsFor,
  type AiOrderPrefill,
  type KabinetAiAction,
  type CustomerAiReply,
  type CustomerAiService,
  type CustomerBotAiFacts,
  perksForAi,
  saysPassedOn,
} from '../customer-bot-ai/customer-bot-ai-rules';
import {
  estimateNameIn,
  finalSumNote,
  mentionsItem,
} from '../customer-bot-ai/estimate-options';
import {
  priceAnswerText,
  tripIsFree,
  visitIsFree,
} from '../customer-bot-ai/price-list';
import { customerPerks } from '../bonus/customer-perks';
import { CustomerBotAiBridge } from './customer-bot-ai.bridge';
import { CustomerBotRequestService } from './customer-bot-request.service';
import { withPendingWaivers } from './customer-balance';
import { companyRatingSummary } from './company-rating-summary';
import { PortfolioItem } from '../../entities/portfolio-item.entity';
import { customerAppUrl } from '../companies/company-telegram.util';
import { overdueDays } from '../customer-app/customer-app-view';
import { businessDateLabel } from '../../common/utils/business-time.util';
import {
  prettyPhone,
  type SocialKind,
} from '../../common/settings/contact-links';
import { esc, typeset } from './telegram-copy';
import { CUSTOMER_COPY, cbtn, hoursText } from './telegram-customer-copy';
import {
  companyContactOf,
  offersOnSite,
  offersWorkshop,
  orderRemaining,
  companyTexts,
  toAiService,
} from './telegram-customer-format';
import { explainButtons, operatorHintText } from './button-hints';
import { kabinetButton, kabinetUrl, type KabinetPlace } from './kabinet-links';
import type { LlmTurn } from '../ai-assistant/llm/llm.types';
import {
  PAYABLE_STATUSES,
  TelegramCustomerFlowService,
} from './telegram-customer-flow.service';
import { TelegramChatService } from './telegram-chat.service';
import { getBotLocale, withBotLocale } from './telegram-locale';
import {
  customerOrderStatus,
  customerScheduleFact,
  customerScheduleLate,
} from './telegram-order-format';
import {
  closedReasonText,
  nextOpenText,
  pickupLimitText,
  type CustomerSchedule,
} from '../../common/settings/customer-schedule';
import { sanitizeServiceArea } from '../../common/settings/service-area';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import {
  TelegramApiService,
  type TelegramInlineButton,
} from './telegram-api.service';

/** `ai:*` tugmalari — har biri MAVJUD bot bo'limiga olib boradi. */
export const AI_CALLBACK_PREFIX = 'ai:';
export const AI_CALLBACKS = [
  'order',
  'prices',
  'contact',
  'orders',
  'account',
] as const;
/** Javob yakuniy summa o'lchovdan keyin ekanini allaqachon aytgan. */
const MEASURE_NOTE_RE =
  /o['‘’`ʻ]?lchan|tortilgan|(aniq|yakuniy)\s+summa|ўлчан|тортилган|(аниқ|якуний)\s+сумма|замер|измер|взвеш|(точн|итогов)\p{L}+\s+сумм/iu;

/** O'z qarzi yoki to'lovi haqida — umumiy «karta bo'ladimi?» emas. */
const MY_MONEY_RE =
  /qarz|hisobim|to['‘’`ʻ]?la(moq|yman|y\s+ol|shim)|qancha\s+to['‘’`ʻ]?lay|қарз|ҳисобим|тўла(моқ|йман|шим)|долг|мой\s+счет|мой\s+счёт|сколько\s+я\s+долж|хочу\s+оплат/iu;

/** Server o'zi «yakuniy summa …» deb yozadi — modelning shu gapi takror. */
export function withoutMeasureNote(answer: string): string {
  const parts = answer.split(/(?<=[.!?])\s+/);
  const kept = parts.filter((x) => !MEASURE_NOTE_RE.test(x));
  return kept.length ? kept.join(' ') : answer;
}

/** Telegram xabari 4096 belgigacha — taxmin va izohga ham joy qolsin. */
const PRICE_LIST_MAX = 3600;

export type AiCallback = (typeof AI_CALLBACKS)[number];

/** «Yozmoqda…» qayta yuborish oralig'i (Telegram uni ~5 s ko'rsatadi). */
export const AI_TYPING_REPEAT_MS = 4_000;

export type AiBotReply = {
  html: string;
  buttons: TelegramInlineButton[][];
  /**
   * Suhbatdan buyurtma qoralamasi — bot javobdan keyin MAVJUD tasdiqlash
   * kartasini ochadi (`TelegramCustomerFlowService.startOrderFromAi`).
   */
  order: AiOrderPrefill | null;
  /** Raqami ulanmagan odam rozi bo'ldi — raqam kelgach shu karta ochiladi. */
  guestOrder: AiOrderPrefill | null;
  /** Raqami ulanmagan odam buyurtmasini / hisobini so'radi — raqam tugmasi. */
  askPhone: 'orders' | 'account' | null;
  /** Javob tili — buyurtma kartasi ham shu tilda chiziladi. */
  locale: 'uz' | 'ru';
  /** Model niyati — `operator` bo'lsa murojaatga «Operator kerak» belgisi. */
  intent: CustomerAiReply['intent'];
  /** Server taxmini — narx so'ralgan (sotuv qiziqishi, `leadNeedOf`). */
  estimate: CustomerAiReply['estimate'];
  /** Mavjud mijoz (buyurtmasi bor) — xizmat savoli lead emas (`leadNeedOf`). */
  existingCustomer: boolean;
  /** Mijozda ochiq murojaat bor — qo'shimcha ma'lumot operatorga yetkaziladi. */
  hadOpenRequest: boolean;
  /** Javob berilgan savol (ketma-ket xabarlar birlashtirilgan). */
  question: string;
  /** Yozishma o'qilgan payt — javob suhbatga shu vaqt bilan yoziladi. */
  readAt: Date;
};

/** Kabinet suhbatidagi AI javobi (`kabinetAnswer`). */
export type KabinetAiReply = {
  text: string;
  intent: CustomerAiReply['intent'];
  estimate: CustomerAiReply['estimate'];
  actions: KabinetAiAction[];
  /** Kabinet formasini oldindan to'ldirish uchun (faqat «Buyurtma berish» bo'lsa). */
  order: AiOrderPrefill | null;
  existingCustomer: boolean;
  hadOpenRequest: boolean;
  question: string;
  readAt: Date;
};

/** Operator so'ragan matn; bo'lmasa sababi — ekranda tilga o'giriladi. */
export type OperatorDraft =
  | { text: string; reason: null }
  | { text: null; reason: 'off' | 'answered' | 'limit' | 'failed' };

/** Javobsiz xabar qolmagan (navbatdagi aylana) — model chaqirilmadi. */
export type AiNothing = 'nothing';

/**
 * Mijoz botining erkin matniga AI javobi — BOT tomoni: ma'lumotni yig'adi,
 * savolni ko'prik orqali AI moduliga beradi va javobni bot uslubida
 * chizadi. `null` — AI ishlamadi (o'chiq, kalit yo'q, javob rad etildi):
 * bot odatdagi «Tushunmadim» ni yuboradi.
 *
 * Ma'lumot faqat SHU korxona va SHU mijozniki (`customer` bot ulangan chat
 * bo'yicha topgan). Tugmalar model emas, niyat bo'yicha server qo'yadi va
 * mavjud oqimlarga olib boradi — AI hech narsa yozmaydi.
 */
@Injectable()
export class CustomerBotAiReplyService {
  private readonly logger = new Logger(CustomerBotAiReplyService.name);

  constructor(
    private readonly bridge: CustomerBotAiBridge,
    private readonly api: TelegramApiService,
    private readonly flow: TelegramCustomerFlowService,
    private readonly requests: CustomerBotRequestService,
    private readonly onlinePay: CompanyOnlinePayService,
    private readonly chat: TelegramChatService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(CustomerOrderRequest)
    private readonly requestRepo: Repository<CustomerOrderRequest>,
    @InjectRepository(Announcement)
    private readonly announcementRepo: Repository<Announcement>,
    @InjectRepository(PortfolioItem)
    private readonly portfolioRepo: Repository<PortfolioItem>,
  ) {}

  async reply(input: {
    companyId: string;
    chatId: string;
    text: string;
    customer: Customer | null;
    /** Navbatdagi aylana: faqat javobsiz xabar bo'lsa javob beriladi. */
    onlyPending?: boolean;
    /** Telegram'dagi ism (`first_name`) — murojaat uchun. */
    profileName?: string | null;
  }): Promise<AiBotReply | 'limit' | 'unavailable' | AiNothing | null> {
    // Sozlama VA super admin o'chirgichi — mijozga «oddiy yozing» deyilgan
    // bilan bir qoida. O'chiq bo'lsa `null` (eski «tushuna olmadim»).
    if (!(await this.flow.aiChatOn(input.companyId))) return null;
    const question = cleanQuestion(input.text);
    if (question.length < 2) return null;

    // Model 10–45 soniya o'ylashi mumkin, Telegram esa «yozmoqda…»
    // belgisini ~5 soniyada o'chiradi — javob tayyor bo'lguncha takrorlanadi
    // (ilgari bir marta yuborilib, mijoz bot qotib qoldi deb o'ylardi).
    const typing = this.keepTyping(input.chatId);
    try {
      return await this.answer(input, question);
    } finally {
      // Murojaat bu yerda OCHILMAYDI — faqat sotuv qiziqishi yoki odam kerak
      // bo'lsa (`leadNeedOf`, bot servisi): AI o'zi hal qilgan xizmat savoli
      // («buyurtmam qayerda?», «rahmat») voronkaga tushmasin (2026-11-22).
      clearInterval(typing);
    }
  }

  /**
   * Ovozli xabarni eshitadi. Uzunlik va hajm fayl yuklanishidan OLDIN
   * tekshiriladi (Telegram ularni xabarda beradi).
   */
  async hearVoice(input: {
    companyId: string;
    chatId: string;
    customerId: string | null;
    voice: NonNullable<TgMessage['voice']>;
  }): Promise<{ heard: string } | { miss: VoiceMiss }> {
    const { voice } = input;
    if (!voice.file_id || !(await this.flow.aiChatOn(input.companyId))) {
      return { miss: 'off' };
    }
    if (
      (voice.duration ?? 0) > CUSTOMER_VOICE_MAX_SECONDS ||
      (voice.file_size ?? 0) > CUSTOMER_VOICE_MAX_BYTES
    ) {
      return { miss: 'long' };
    }
    const fileId = voice.file_id;
    const typing = this.keepTyping(input.chatId);
    try {
      const heard = await this.bridge.hear({
        companyId: input.companyId,
        chatId: input.chatId,
        customerId: input.customerId,
        channel: 'telegram',
        mimeType: voice.mime_type || 'audio/ogg',
        locale: getBotLocale(),
        load: async () => {
          const path = await this.api.getFilePath(fileId);
          return path ? this.api.downloadFile(path) : null;
        },
      });
      return heard ? { heard } : { miss: 'failed' };
    } finally {
      clearInterval(typing);
    }
  }

  /** Rasm tavsifi (`customer-photo-rules.ts`); AI o'chiq yoki ko'rmasa `null`. */
  async lookPhoto(input: {
    companyId: string;
    chatId: string;
    customerId: string | null;
    fileId: string;
  }): Promise<string | null> {
    if (!(await this.flow.aiChatOn(input.companyId))) return null;
    const typing = this.keepTyping(input.chatId);
    try {
      return await this.bridge.look({
        companyId: input.companyId,
        chatId: input.chatId,
        customerId: input.customerId,
        channel: 'telegram',
        load: async () => {
          const path = await this.api.getFilePath(input.fileId);
          return path ? this.api.downloadFile(path) : null;
        },
      });
    } finally {
      clearInterval(typing);
    }
  }

  /**
   * Kabinetdagi mikrofon: ovoz MATNGA aylanadi, xolos — mijoz uni yozish
   * maydonida ko'rib, tuzatib, o'zi yuboradi (`kabinetAnswer`).
   */
  async hearKabinet(input: {
    companyId: string;
    chatId: string;
    customerId: string;
    audio: Buffer;
    mimeType: string;
    locale: 'uz' | 'ru';
  }): Promise<string | null> {
    if (!(await this.flow.aiChatOn(input.companyId))) return null;
    const { audio, ...rest } = input;
    return this.bridge.hear({
      ...rest,
      channel: 'kabinet',
      load: () => Promise.resolve(audio),
    });
  }

  private keepTyping(chatId: string): ReturnType<typeof setInterval> {
    const send = () => void this.api.sendTyping(chatId).catch(() => undefined);
    send();
    return setInterval(send, AI_TYPING_REPEAT_MS);
  }

  private async answer(
    input: {
      companyId: string;
      chatId: string;
      customer: Customer | null;
      onlyPending?: boolean;
      profileName?: string | null;
    },
    question: string,
  ): Promise<AiBotReply | 'limit' | 'unavailable' | AiNothing | null> {
    // Xotira — bot yozishmasidan (operator xabarlari ham). Javobsiz turgan
    // ketma-ket xabarlar («salom» + «gilam qancha?») — BITTA savol.
    const readAt = new Date();
    const [memory, pastChat] = await Promise.all([
      this.chat
        .aiMemory(input.companyId, input.chatId, input.customer?.id ?? null)
        .catch(() => null),
      this.chat
        .pastChat(input.companyId, input.chatId, input.customer?.id ?? null)
        .catch(() => []),
    ]);
    if (input.onlyPending && memory && !memory.pending) return 'nothing';
    if (memory?.pending) question = cleanQuestion(memory.pending);
    const base = {
      companyId: input.companyId,
      chatId: input.chatId,
      customerId: input.customer?.id ?? null,
      question,
    };
    let facts: CustomerBotAiFacts | null;
    try {
      facts = await this.facts(input.companyId, input.chatId, input.customer);
    } catch (err) {
      // AI hech qachon botni yiqitmaydi — shablon javob ketadi, sabab izda.
      this.logger.warn(`Mijoz boti AI: ma'lumot yig'ilmadi — ${String(err)}`);
      await this.bridge.skipped(base, `facts: ${String(err).slice(0, 300)}`);
      return 'unavailable';
    }
    if (!facts) return 'unavailable';
    try {
      const answer = await this.bridge.ask({
        ...base,
        facts: {
          ...facts,
          continuing: !!memory?.history.length,
          profileName: input.profileName?.trim() || null,
          pastChat: pastChat.length ? pastChat : undefined,
          operatorSaid: memory?.operatorSaid.length
            ? memory.operatorSaid
            : undefined,
        },
        ...(memory
          ? { history: memory.history, customerText: memory.customerText }
          : {}),
      });
      if (answer === 'limit') return 'limit';
      // AI yoqilgan, mijoz aniq yozgan — javob bo'lmagani bizdagi gap
      // (model band, javob tekshiruvdan o'tmadi): «tushuna olmadim» emas.
      if (!answer) return 'unavailable';
      // Karta (taxmin, izoh) va tugmalar — javob TILIDA: ruscha yozgan
      // mijozga o'zbekcha tugma chiqmasin (kirillcha o'zbekka — o'zbekcha).
      const ui =
        answer.lang === 'ru' ? 'ru' : answer.lang ? 'uz' : facts.locale;
      // To'lamoqchi — «Hisobim» orqali emas, DARHOL to'lash tugmalari
      // (o'sha `pay:` yo'li, `resolvePayLink` qoidasi).
      const payRows =
        answer.intent === 'pay' && input.customer && facts.canPayOnline
          ? await this.flow.payButtons(input.customer).catch(() => [])
          : [];
      return withBotLocale(ui, () =>
        this.render(
          answer,
          { ...facts, locale: ui },
          !!input.customer,
          question,
          readAt,
          payRows,
          input.companyId,
          memory,
        ),
      );
    } catch (err) {
      this.logger.warn(`Mijoz boti AI: ${String(err)}`);
      await this.bridge.skipped(base, `ai: ${String(err).slice(0, 300)}`);
      return 'unavailable';
    }
  }

  /**
   * Brauzerdagi Kabinet suhbati (`KabinetAiChatService`): bot bilan BIR
   * ma'lumot, xotira (`telegram_chat_messages`, `kabinet:` kaliti) va AI —
   * lekin «yozmoqda…», HTML va inline tugma yo'q. Tugmalar Kabinet
   * ekranlari (`kabinetActionsFor`), qoralama — forma uchun.
   * `null` — AI o'chiq (korxona yoki super admin).
   */
  async kabinetAnswer(input: {
    companyId: string;
    chatId: string;
    customer: Customer;
    locale: 'uz' | 'ru';
  }): Promise<KabinetAiReply | 'limit' | 'unavailable' | null> {
    if (!(await this.flow.aiChatOn(input.companyId))) return null;
    const readAt = new Date();
    const [memory, pastChat] = await Promise.all([
      this.chat
        .aiMemory(input.companyId, input.chatId, input.customer.id)
        .catch(() => null),
      this.chat
        .pastChat(input.companyId, input.chatId, input.customer.id)
        .catch(() => []),
    ]);
    const question = cleanQuestion(memory?.pending ?? '');
    if (question.length < 2) return 'unavailable';
    const base = {
      companyId: input.companyId,
      chatId: input.chatId,
      customerId: input.customer.id,
      question,
    };
    try {
      const facts = await withBotLocale(input.locale, () =>
        this.facts(input.companyId, input.chatId, input.customer),
      );
      if (!facts) return 'unavailable';
      const answer = await this.bridge.ask({
        ...base,
        facts: {
          ...facts,
          channel: 'kabinet',
          continuing: !!memory?.history.length,
          pastChat: pastChat.length ? pastChat : undefined,
          operatorSaid: memory?.operatorSaid.length
            ? memory.operatorSaid
            : undefined,
        },
        ...(memory
          ? { history: memory.history, customerText: memory.customerText }
          : {}),
      });
      if (answer === 'limit') return 'limit';
      if (!answer) return 'unavailable';
      const ui: 'uz' | 'ru' =
        answer.lang === 'ru' ? 'ru' : answer.lang ? 'uz' : input.locale;
      const lines = [answer.answer];
      // Shu hisob suhbatda allaqachon ko'rsatilgan bo'lsa — har javobda
      // takrorlanmaydi (mijoz o'lchamni bir marta aytadi, model esa uni har
      // safar qayta hisoblaydi). Forma uchun `estimate` baribir qaytadi.
      const shown =
        !!answer.estimate &&
        (memory?.history ?? []).some(
          (h) =>
            h.role === 'assistant' && estimateSaid(h.text, answer.estimate!),
        );
      if (answer.estimate && !shown) {
        const e = answer.estimate;
        lines.push(
          '',
          `${estimateNameIn(e, facts.services, ui)} — ${ui === 'ru' ? 'примерно' : 'taxminan'} ${estimateTotalText(e, ui)}`,
          estimateCalc(e, ui),
        );
        // Model o'zi «o'lchangandan keyin» degan bo'lsa — takrorlanmaydi.
        if (!MEASURE_NOTE_RE.test(answer.answer)) {
          lines.push(finalSumNote(e.unitType, ui));
        }
      }
      const actions = kabinetActionsFor(answer, facts);
      return {
        // Birinchi qator — modelniki, qolgani server qo'shgani.
        text: [
          lines[0],
          ...lines.slice(1).map((l) => inScript(l, answer.lang)),
        ].join('\n'),
        intent: answer.intent,
        estimate: answer.estimate,
        actions,
        // Forma faqat «Buyurtma berish» tugmasi bo'lsa ochiladi.
        order: actions.includes('order') ? answer.order : null,
        existingCustomer: isExistingCustomer(facts),
        hadOpenRequest: !!facts.customer?.hasOpenRequest,
        question,
        readAt,
      };
    } catch (err) {
      this.logger.warn(`Kabinet AI: ${String(err)}`);
      await this.bridge.skipped(base, `ai: ${String(err).slice(0, 300)}`);
      return 'unavailable';
    }
  }

  /**
   * Instagram AI agenti uchun MA'LUMOT — bot bilan BIR manba (katalog, ish
   * vaqti, savol-javoblar, mijozning buyurtmalari). Farqi: kanal belgisi
   * (tugma/karta yo'q) va ochiq so'rov — Instagram'da suhbatning o'zi
   * murojaat, u «yangi so'rov ochilmaydi» deb javobni to'smaydi.
   */
  async instagramFacts(input: {
    companyId: string;
    chatId: string;
    customer: Customer | null;
    customerPhoneKnown: boolean;
    profileName?: string | null;
    operatorSaid?: string[];
    customerPhone?: string | null;
    /** «Shu odammi?» tasdiqlanmagan — `customer` berilmaydi. */
    identityPending?: boolean;
  }): Promise<CustomerBotAiFacts | null> {
    const facts = await this.facts(
      input.companyId,
      input.chatId,
      input.customer,
    );
    if (!facts) return null;
    return {
      ...facts,
      channel: 'instagram',
      customerPhoneKnown: input.customerPhoneKnown,
      profileName: input.profileName?.trim() || null,
      customerPhone: input.customerPhone ?? null,
      identityPending: input.identityPending,
      operatorSaid: input.operatorSaid?.length ? input.operatorSaid : undefined,
      orderingEnabled: true,
      customer: facts.customer
        ? { ...facts.customer, hasOpenRequest: false }
        : null,
    };
  }

  /**
   * Operator so'ragan QORALAMA: AI bilgan narx, buyurtma va suhbat bo'yicha
   * matn yozadi, yuborish — operatorning o'zi. Mijozga ham, murojaatga ham
   * hech narsa tegmaydi. Matn manbai har kanalda o'ziniki, qoida bitta.
   */
  async operatorDraft(input: {
    companyId: string;
    chatId: string;
    customer: Customer | null;
    /** Instagram o'z yozishmasini beradi; bo'lmasa — bot suhbati. */
    talk?: {
      pending: string;
      history: LlmTurn[];
      customerText: string;
      pastChat: string[];
      channel: 'instagram';
      phone: string | null;
      identityPending?: boolean;
    };
  }): Promise<OperatorDraft> {
    if (!input.talk && !(await this.flow.aiChatOn(input.companyId))) {
      return { text: null, reason: 'off' };
    }
    const [memory, past] = input.talk
      ? [input.talk, input.talk.pastChat]
      : await Promise.all([
          this.chat.aiMemory(
            input.companyId,
            input.chatId,
            input.customer?.id ?? null,
          ),
          this.chat.pastChat(
            input.companyId,
            input.chatId,
            input.customer?.id ?? null,
          ),
        ]);
    const question = cleanQuestion(memory?.pending ?? '');
    if (question.length < 2) return { text: null, reason: 'answered' };
    const facts = await this.facts(
      input.companyId,
      input.chatId,
      input.customer,
    );
    if (!facts) return { text: null, reason: 'failed' };
    const answer = await this.bridge.ask({
      companyId: input.companyId,
      chatId: input.chatId,
      customerId: input.customer?.id ?? null,
      question,
      facts: {
        ...facts,
        draft: true,
        ...(input.talk
          ? {
              channel: input.talk.channel,
              customerPhoneKnown: !!input.talk.phone,
              customerPhone: input.talk.phone,
              identityPending: input.talk.identityPending,
            }
          : {}),
        continuing: !!memory?.history.length,
        pastChat: past.length ? past : undefined,
        // Suhbat ochiq murojaatda ketyapti — «so'rovingiz bor» deyilmasin.
        customer: facts.customer
          ? { ...facts.customer, hasOpenRequest: false }
          : null,
      },
      history: memory?.history,
      customerText: memory?.customerText,
    });
    if (answer === 'limit') return { text: null, reason: 'limit' };
    if (!answer) return { text: null, reason: 'failed' };
    const ui = answer.lang === 'ru' ? 'ru' : 'uz';
    const e = answer.estimate;
    return {
      text: [
        answer.answer,
        ...(e
          ? [
              '',
              `${e.serviceName} — ${ui === 'ru' ? 'примерно' : 'taxminan'} ${estimateTotalText(e, ui)}`,
              estimateCalc(e, ui),
            ].map((l) => inScript(l, answer.lang))
          : []),
      ].join('\n'),
      reason: null,
    };
  }

  /**
   * Instagram: to'lamoqchi mijozga to'lov HAVOLALARI (tugma yo'q). Botdagi
   * «To'lash» bilan BIR qoida: to'lanadigan buyurtmalar `payButtons` dan,
   * havola `resolvePayLink` dan (xodim kelishgan qismli havola o'zgarmaydi).
   * Ko'pi bilan 3 ta; havola bermagan buyurtma (to'lov jarayonda) tashlanadi.
   */
  async payLinks(
    customer: Customer,
  ): Promise<{ orderNumber: number; amount: number; url: string }[]> {
    const rows = await this.flow.payButtons(customer);
    const out: { orderNumber: number; amount: number; url: string }[] = [];
    for (const [btn] of rows.slice(0, 3)) {
      const orderId = String(btn.callback_data ?? '').replace(/^pay:/, '');
      const num = /№\s?(\d+)/.exec(btn.text)?.[1];
      if (!orderId || !num) continue;
      const d = await this.flow.resolvePayLink(customer, orderId, {
        returnUrl: null,
      });
      if (d.kind === 'link') {
        out.push({ orderNumber: Number(num), amount: d.amount, url: d.url });
      }
    }
    return out;
  }

  /** Korxonaning mijozga ko'rsatiladigan asosiy telefoni (Instagram javobi uchun). */
  async companyPhone(companyId: string): Promise<string | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: [
        'id',
        'name',
        'phone',
        'customerPhone',
        'address',
        'contactLinks',
        'attendanceRules',
        'telegramBotDescription',
      ],
    });
    if (!company) return null;
    const contact = companyContactOf(company, null);
    return contact.phone ?? contact.phones[0] ?? null;
  }

  private async facts(
    companyId: string,
    chatId: string,
    customer: Customer | null,
  ): Promise<CustomerBotAiFacts | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: [
        'id',
        'name',
        'phone',
        'customerPhone',
        'address',
        'telegramBotDescription',
        'attendanceRules',
        'contactLinks',
        'timingRules',
        'autoPromiseEnabled',
        'serviceArea',
        'bonusProgram',
      ],
    });
    if (!company) return null;
    const bonus = normalizeBonusProgram(company.bonusProgram);
    const settings = await this.flow.settingsFor(companyId);
    const contact = companyContactOf(company, settings.hours);
    const contactMore =
      !!contact.address ||
      !!contact.location ||
      !!contact.hours ||
      contact.socials.length > 0;
    const services = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      select: [
        'id',
        'name',
        'pricePerUnit',
        'onSitePricePerUnit',
        'expressPricePerUnit',
        'unitType',
        'fulfillmentScope',
        'description',
        'addons',
        'itemName',
        'itemKind',
        'variantName',
        'sizeName',
        'typeName',
        'translations',
      ],
      order: { name: 'ASC' },
      // 40 edi: 42 xizmatli korxonada oxirgi ikkitasini AI bilmasdi (2026-12-26).
      take: 120,
    });
    const [ordering, payProvider, rating, portfolioCount] = await Promise.all([
      this.flow.orderingFor(companyId, chatId),
      this.onlinePay.provider(companyId).catch(() => null),
      companyRatingSummary(this.orderRepo, companyId),
      this.portfolioRepo.count({ where: { companyId, published: true } }),
    ]);

    const locale = getBotLocale();
    const schedule = await this.flow.scheduleFor(companyId);
    return {
      locale,
      companyName: contact.name,
      now: tashkentNowText(new Date(), locale),
      openNow: schedule.openNow,
      closedNote: closedNoteOf(schedule, 'uz'), // MA'LUMOT o'zbekcha — model o'zi tarjima qiladi
      pickupNote: pickupLimitText(schedule, 'uz'),
      canToday: schedule.canToday,
      canTomorrow: schedule.canTomorrow,
      about: aboutText(
        settings.welcome[locale],
        company.telegramBotDescription,
        settings.cabinet.tagline[locale],
      ),
      experience: experienceOf(settings.ai.foundedYear),
      landmark: settings.ai.landmark,
      hasMapPoint: !!contact.location,
      socials: contact.socials.map((s) => SOCIAL_NAME[s.kind]),
      rating,
      hasPortfolio: portfolioCount > 0,
      cabinet:
        !!customerAppUrl(process.env.FRONTEND_URL, companyId) &&
        (await this.flow.hasKabinet(companyId)),
      serviceAreaKm: serviceAreaKmOf(company),
      faq: settings.ai.faq,
      freeTrip: tripIsFree(settings.ai.faq, companyTexts(settings, company)),
      freeVisit: visitIsFree(settings.ai.faq, companyTexts(settings, company)),
      hours: contact.hours ? hoursText(contact.hours) : null,
      address: contact.address,
      hasPhone: !!contact.phone || contact.phones.length > 0,
      phones: [contact.phone, ...contact.phones].filter(
        (p): p is string => !!p,
      ),
      contactEmpty: !contact.phone && !contact.phones.length && !contactMore,
      contactMore,
      leadDays: customerLeadDays(company, OrderType.STANDARD),
      expressLeadDays: customerLeadDays(company, OrderType.EXPRESS),
      services: services.map(toAiService),
      customer: customer ? await this.customerFacts(customer) : null,
      welcomeGift:
        !customer && bonus.enabled && bonus.kabinetGift > 0
          ? { amount: bonus.kabinetGift, maxPercent: bonus.maxPayPercent }
          : null,
      announcements: await this.announcementLines(companyId, customer),
      orderingEnabled: ordering,
      canPayOnline: payProvider !== null,
      onlinePayName:
        payProvider === 'rahmat' ? 'Rahmat: karta yoki to‘lov ilovasi' : 'Click',
    };
  }

  /** Amaldagi e'lonlar — shu odamga atalgani (Kabinet bilan bir qoida). */
  private async announcementLines(
    companyId: string,
    customer: Customer | null,
  ): Promise<string[]> {
    const hasOrder = customer
      ? (await this.orderRepo.count({
          where: {
            companyId,
            customerId: customer.id,
            status: Not(OrderLifecycleStatus.CANCELLED),
          },
        })) > 0
      : false;
    const items = await liveAnnouncementsFor(
      this.announcementRepo,
      companyId,
      hasOrder,
    );
    return items.slice(0, 5).map(aiAnnouncementLine);
  }

  private async customerFacts(
    customer: Customer,
  ): Promise<NonNullable<CustomerBotAiFacts['customer']>> {
    const open = await this.orderRepo.find({
      where: {
        companyId: customer.companyId,
        customerId: customer.id,
        status: Not(
          In([OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED]),
        ),
      },
      relations: ['items'],
      order: { orderNumber: 'DESC' },
      take: 5,
    });
    // Qoldiq server bilan bir xil — kutilayotgan kechish ham ayiriladi.
    const views = await withPendingWaivers(this.orderRepo.manager, open);
    // O'zi yuborgan so'rov, bo'lmasa boshqa kanaldagi ochiq murojaati
    // (qo'ng'iroq, Instagram) — bitta odam, bitta murojaat: AI uni bilsin va
    // yangi so'rov kartasini ochmasin.
    const pending =
      (await this.requests.pendingRequest(customer.companyId, customer.id)) ??
      (await this.requestRepo.findOne({
        where: {
          companyId: customer.companyId,
          customerId: customer.id,
          status: 'pending',
          // AI suhbatidan ochilgan murojaat (`bot_chat`) — mijoz hali hech
          // narsa YUBORMAGAN: u «ochiq so'rov» bo'lsa, birinchi savoldan
          // keyin «Buyurtma berish» yashirinardi (2026-12-07, Kabinet
          // sinovida topildi). Yuborilgan so'rov shu qatorni to'ldiradi.
          source: Not('bot_chat'),
        },
        order: { createdAt: 'DESC' },
      }));
    const completedOrders = await this.orderRepo.count({
      where: {
        companyId: customer.companyId,
        customerId: customer.id,
        status: OrderLifecycleStatus.COMPLETED,
      },
    });
    // Tarix — qaytgan mijozga shaxsiy gap uchun (audit 2026-11-30: AI faqat
    // buyurtmalar SONINI bilardi, nima va qachon ekanini emas).
    const last = completedOrders
      ? await this.orderRepo.findOne({
          where: {
            companyId: customer.companyId,
            customerId: customer.id,
            status: OrderLifecycleStatus.COMPLETED,
          },
          relations: ['items', 'items.service'],
          order: {
            completedAt: { direction: 'DESC', nulls: 'LAST' },
            orderNumber: 'DESC',
          },
        })
      : null;
    const lastItems = last ? liveOrderItems(last.items ?? []) : [];
    const closed = pending
      ? null
      : await this.requestRepo.findOne({
          where: {
            companyId: customer.companyId,
            customerId: customer.id,
            status: In(['declined', 'unreachable', 'cancelled', 'not_order']),
            updatedAt: MoreThan(new Date(Date.now() - 90 * 86_400_000)),
          },
          order: { updatedAt: 'DESC' },
        });
    // Buyurtmadan ESKI yopilgan murojaat — endi ahamiyatsiz (keyin buyurtma bergan).
    const lastRequest =
      closed && !(last?.completedAt && last.completedAt > closed.updatedAt)
        ? {
            at: tashkentWhenText(closed.updatedAt).replace(/ \d{2}:\d{2}$/, ''),
            status: closed.status as
              'declined' | 'unreachable' | 'cancelled' | 'not_order',
            reason: closed.declineReason ?? null,
          }
        : null;
    // Bonus bilinmasa ham AI ishlayveradi: so'ralsa «operator aytadi».
    const perks = await customerPerks(
      this.orderRepo.manager,
      customer.companyId,
      customer.id,
    )
      .then(perksForAi)
      .catch((err) => {
        this.logger.warn(`Mijoz AI: bonus o'qilmadi — ${String(err)}`);
        return null;
      });
    return {
      name: customer.fullName,
      perks,
      debt: Number(customer.debtBalance) || 0,
      debtDue:
        Number(customer.debtBalance) > 0 && customer.debtDueAt
          ? businessDateLabel(new Date(customer.debtDueAt))
          : null,
      debtOverdueDays:
        Number(customer.debtBalance) > 0
          ? overdueDays(customer.debtDueAt)
          : null,
      hasOpenRequest: !!pending,
      openRequest: pending
        ? {
            origin:
              pending.source === 'instagram'
                ? 'instagram'
                : CUSTOMER_SUBMITTED_SOURCES.includes(
                      pending.source as (typeof CUSTOMER_SUBMITTED_SOURCES)[number],
                    )
                  ? 'self'
                  : 'call',
            sentAt: tashkentWhenText(pending.createdAt),
            services: (pending.services ?? []).map((s) => s.name),
            mode:
              pending.fulfillmentMode === 'on_site' ||
              pending.fulfillmentMode === 'workshop'
                ? pending.fulfillmentMode
                : null,
            when: pending.preferredWhen,
            address: withoutDots(pending.addressText),
            comment: pending.comment,
            talked: !!pending.firstContactAt,
            attempts: pending.attempts ?? 0,
            callbackAt:
              pending.callbackAt && pending.callbackAt.getTime() > Date.now()
                ? tashkentWhenText(pending.callbackAt)
                : null,
          }
        : null,
      completedOrders,
      lastOrder: last
        ? {
            orderNumber: last.orderNumber,
            completedAt: last.completedAt
              ? tashkentWhenText(last.completedAt).replace(/ \d{2}:\d{2}$/, '')
              : null,
            services: [
              ...new Set(
                lastItems
                  .map((i) => i.service?.name)
                  .filter((n): n is string => !!n),
              ),
            ],
            itemCount: lastItems.length,
            total: Number(last.totalAmount) || 0,
          }
        : null,
      lastRequest,
      hasSavedLocation:
        Number.isFinite(Number(customer.locationLat)) &&
        customer.locationLat != null &&
        customer.locationLng != null,
      openOrders: views.map((o) => ({
        orderNumber: o.orderNumber,
        status: customerOrderStatus(o).title,
        itemCount: liveOrderItems(o.items ?? []).length,
        remaining: orderRemaining({
          total: Number(o.totalAmount) || 0,
          paid: Number(o.paidAmount) || 0,
          waived: Number(o.waivedAmount) || 0,
        }),
        // Bot kartasidagi vaqt bilan BIR manba — AI boshqa vaqt aytmasin.
        schedule: scheduleText(o),
        late: customerScheduleLate(o),
        // «Hisobim» dagi to'lov tugmasi bilan BIR qoida.
        payable: PAYABLE_STATUSES.includes(o.status),
        express: o.orderType === OrderType.EXPRESS,
        urgent: !!o.isUrgent,
      })),
    };
  }

  private render(
    reply: CustomerAiReply,
    facts: CustomerBotAiFacts,
    linked: boolean,
    question: string,
    readAt: Date,
    payRows: TelegramInlineButton[][] = [],
    companyId?: string,
    memory: {
      orderWaySaid: boolean;
      operatorTold: boolean;
      customerText: string;
    } | null = null,
  ): AiBotReply {
    // Kimligini bilmaymiz: Kabinetga yuborish o'rniga raqami shu yerda
    // so'raladi va javob darhol chiqadi (`AI_ORDER_CONTACT`).
    const askPhone =
      linked || facts.identityPending
        ? null
        : reply.intent === 'orders'
          ? ('orders' as const)
          : reply.intent === 'pay' && MY_MONEY_RE.test(question)
            ? ('account' as const)
            : null;
    const parts = [
      askPhone
        ? inScript(CUSTOMER_COPY.aiNeedsPhone(askPhone), reply.lang)
        : reply.prices
          ? typeset(
              priceAnswerText(reply.prices, reply.lang, {
                html: true,
                fits: (t) => t.length <= PRICE_LIST_MAX,
              }),
            )
          : esc(
              !linked && reply.guestOrder
                ? agreedLead(reply.answer) ||
                    inScript(CUSTOMER_COPY.aiAgreed(), reply.lang)
                : reply.estimate
                  ? withoutMeasureNote(reply.answer)
                  : reply.answer,
            ),
    ];
    if (reply.estimate) {
      parts.push(
        '',
        inScript(
          CUSTOMER_COPY.aiEstimate(
            estimateNameIn(reply.estimate, facts.services, facts.locale),
            estimateTotalText(reply.estimate, facts.locale),
            estimateCalc(reply.estimate, facts.locale),
            finalSumNote(reply.estimate.unitType, facts.locale),
          ),
          reply.lang,
        ),
      );
    }
    if (!linked && reply.guestOrder)
      parts.push('', inScript(CUSTOMER_COPY.aiOrderNeedsPhone(), reply.lang));
    // Operatorga o'tdi: kim va qayerda javob beradi — bot servisi xabarni
    // HAQIQATAN yuboradi (`handOff`). Raqam bor bo'lsa shu yerda: «Aloqa» ni
    // bosib, yana bitta xabar kutish kerak emas.
    const phones = (facts.phones ?? []).slice(0, 2).map(prettyPhone);
    if (reply.intent === 'operator' && !memory?.operatorTold)
      parts.push(
        '',
        inScript(
          operatorHintText({
            linked,
            told: saysPassedOn(reply.answer),
            phone: phones[0] ?? null,
          }),
          reply.lang,
        ),
      );
    const phoneShown =
      phones.length > 0 &&
      (reply.intent === 'contact' || reply.intent === 'operator');
    if (
      reply.intent === 'contact' &&
      // Model raqamni suhbat tarixidan o'zi yozgan — ikkinchi marta emas.
      phones.length &&
      !reply.answer
        .replace(/\D/g, '')
        .includes(phones[0].replace(/\D/g, '').slice(-9))
    )
      parts.push('', inScript(CUSTOMER_COPY.aiPhones(phones), reply.lang));
    // Karta yoki raqam so'rovi chiqsa inline tugma yo'q — izoh ham.
    const card = linked ? reply.order : reply.guestOrder;
    const { rows, hints } =
      card || askPhone
        ? { rows: [], hints: [] }
        : explainButtons({
            rows: buttonsFor(
              reply,
              // Raqam shu yerda yozildi: «Aloqa» faqat undan boshqa narsa
              // (manzil, xarita, ijtimoiy tarmoq) bo'lsa kerak.
              phoneShown && !facts.contactMore
                ? { ...facts, contactEmpty: true }
                : facts,
              linked,
              payRows,
              companyId,
            ),
            answer: parts.join('\n'),
            priced: !!reply.priced,
            known: mentionsItem(
              facts.services,
              `${memory?.customerText ?? ''}\n${question}`,
            ),
            orderWaySaid: !!memory?.orderWaySaid,
            operator: reply.intent === 'operator',
            phoneShown,
          });
    for (const h of hints) parts.push('', inScript(esc(h), reply.lang));
    return {
      html: parts.join('\n'),
      // Kirillda yozgan mijozga tugma ham kirillda — gapdagi nomi bilan bir xil.
      buttons: rows.map((row) =>
        row.map((b) => ({ ...b, text: inScript(b.text, reply.lang) })),
      ),
      askPhone,
      order: linked ? reply.order : null,
      guestOrder: linked ? null : (reply.guestOrder ?? null),
      locale: facts.locale,
      intent: reply.intent,
      estimate: reply.estimate,
      existingCustomer: isExistingCustomer(facts),
      hadOpenRequest: !!facts.customer?.hasOpenRequest,
      question,
      readAt,
    };
  }
}

const ASKS_AGAIN_RE =
  /\?$|raqam|tugma|karta|tayyorla|tekshir|тайёрла|текшир|подготов|проверьте|manzilingiz|рақам|тугма|манзилингиз|номер|кнопк|адрес/iu;

/**
 * Rozi bo'lgan odamga yana savol berilmaydi — bitta qadam qoldi: raqami, uni
 * ostidagi qator so'raydi. Modelning shu haqdagi gaplari takror bo'lardi.
 */
export function agreedLead(answer: string): string {
  return answer
    .split(/(?<=[.!?])\s+/)
    .filter((x) => !ASKS_AGAIN_RE.test(x.trim()))
    .join(' ')
    .trim();
}

/** Yopiq paytda: sabab + keyingi ish vaqti (botdagi xabar bilan bir qoida). */
function closedNoteOf(s: CustomerSchedule, locale: 'uz' | 'ru'): string | null {
  if (s.openNow !== false) return null;
  const reason = closedReasonText(s, locale);
  const next = s.next
    ? `operator keyingi ish vaqti: ${nextOpenText(s.next, locale)}`
    : null;
  return [reason, next].filter(Boolean).join('; ') || null;
}

/** «Yetkazish vaqti: Ertaga, kun davomida» — kartadagi qator, HTML'siz. */
function scheduleText(order: Order): string | null {
  const fact = customerScheduleFact(order);
  return fact ? `${fact[0]}: ${fact[1]}` : null;
}

/** Ijtimoiy tarmoq NOMI — AI faqat nomini aytadi, havola «Aloqa» tugmasida. */
const SOCIAL_NAME: Record<SocialKind, string> = {
  telegram: 'Telegram',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  website: 'veb-sayt',
};

/** Hudud faqat ISHLAYDIGAN bo'lsa (radius + sex nuqtasi) aytiladi. */
function serviceAreaKmOf(
  company: Pick<Company, 'serviceArea' | 'attendanceRules'>,
): number | null {
  const { radiusKm } = sanitizeServiceArea(company.serviceArea);
  if (radiusKm == null) return null;
  return resolveAttendanceRules(company.attendanceRules).location
    ? radiusKm
    : null;
}

/**
 * Niyat → tugma. Har tugma mavjud bo'limga (`ai:*` → bot servisi); to'lov
 * «Hisobim» orqali — u yerda to'lov tugmalari `resolvePayLink` qoidasi bilan.
 */
export function buttonsFor(
  reply: CustomerAiReply,
  facts: Pick<CustomerBotAiFacts, 'orderingEnabled' | 'canPayOnline'> &
    Partial<Pick<CustomerBotAiFacts, 'customer' | 'contactEmpty'>>,
  linked: boolean,
  /** To'lanadigan buyurtmalar tugmalari (`payButtons`) — `pay` niyatida. */
  payRows: TelegramInlineButton[][] = [],
  /** Kabinet bo'lsa tugmalar o'sha sahifani ochadi (`kabinet-links.ts`). */
  companyId?: string,
): TelegramInlineButton[][] {
  const app = (
    place: KabinetPlace,
    fallback: TelegramInlineButton,
    text?: string,
  ): TelegramInlineButton =>
    (companyId ? kabinetButton(companyId, place, text) : null) ?? fallback;
  if (reply.intent === 'pay' && linked && payRows.length) {
    // Ko'pi bilan 3 ta to'g'ridan-to'g'ri; ko'p bo'lsa — qolgani «Hisobim» da.
    const rows = payRows.slice(0, 3);
    if (payRows.length > 3) {
      rows.push([
        app('account', {
          text: CUSTOMER_COPY.aiMyAccountBtn(),
          callback_data: `${AI_CALLBACK_PREFIX}account`,
        }),
      ]);
    }
    return rows;
  }
  const btn = (text: string, cb: AiCallback): TelegramInlineButton => ({
    text,
    callback_data: `${AI_CALLBACK_PREFIX}${cb}`,
  });
  const row: TelegramInlineButton[] = [];
  // Ochiq so'rovi bor — «Buyurtma berish» takror so'rov ochardi.
  const wantsOrder =
    (reply.intent === 'order' || !!reply.estimate) &&
    !facts.customer?.hasOpenRequest;
  // Qoralama bo'lsa tasdiqlash kartasi o'zi chiqadi — tugma ortiqcha.
  if (wantsOrder && facts.orderingEnabled && !reply.order) {
    row.push(
      app('order', { ...btn(cbtn('ORDER'), 'order'), style: 'success' }),
    );
  }
  if (reply.intent === 'prices')
    row.push(
      app(
        'prices',
        btn(cbtn('PRICES'), 'prices'),
        CUSTOMER_COPY.pricesCalcBtn(),
      ),
    );
  // Raqami ulanmagan odam: Kabinetning o'zi kirishni so'raydi, botda esa
  // pastki «Raqamni ulashish» endi yo'q — tugmasiz «ulashing» quruq gap edi.
  const canOpen = linked || !!(companyId && kabinetUrl(companyId));
  // «Karta bilan to'lasa bo'ladimi?» — hali mijoz emas, hisobi yo'q.
  if (reply.intent === 'pay' && linked) {
    row.push(app('account', btn(CUSTOMER_COPY.aiMyAccountBtn(), 'account')));
  }
  if (reply.intent === 'orders' && canOpen)
    row.push(app('orders', btn(cbtn('MY_ORDERS'), 'orders')));
  if (
    !facts.contactEmpty &&
    (reply.intent === 'contact' ||
      reply.intent === 'operator' ||
      (wantsOrder && !facts.orderingEnabled))
  ) {
    row.push(btn(cbtn('CONTACT'), 'contact'));
  }
  return row.length ? [row.slice(0, 2)] : [];
}
