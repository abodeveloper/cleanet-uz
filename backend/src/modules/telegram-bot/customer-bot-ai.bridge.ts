import type { LlmTurn } from '../ai-assistant/llm/llm.types';
import { Injectable } from '@nestjs/common';
import type {
  BriefRow,
  BriefService,
  LeadBrief,
} from '../customer-bot-ai/lead-brief-rules';
import type {
  CustomerAiReply,
  CustomerBotAiFacts,
} from '../customer-bot-ai/customer-bot-ai-rules';

export type CustomerBotAiQuestion = {
  companyId: string;
  chatId: string;
  customerId: string | null;
  question: string;
  facts: CustomerBotAiFacts;
  /**
   * Kanal o'z yozishmasini beradi (Instagram — butun suhbat bizda). Bo'lmasa
   * AI jurnalidan oxirgi 2 soat, 3 savol (Telegram).
   */
  history?: LlmTurn[];
  /** Mijozning shu suhbatdagi so'zlari (raqam va manzil manbai) — kanal beradi. */
  customerText?: string;
};

/** `limit` — kunlik chegara tugadi; `null` — AI javob bermadi (shablon). */
export type CustomerBotAiAnswer = CustomerAiReply | 'limit' | null;

export type CustomerBotAiHandler = (
  q: CustomerBotAiQuestion,
) => Promise<CustomerBotAiAnswer>;

/**
 * Mijoz boti ↔ AI ko'prigi. Bot moduli `AiAssistantModule` ni import qila
 * OLMAYDI — u (davomat, obuna orqali) `CompaniesModule` → `TelegramBotModule`
 * ga qaytib, modullar aylanasini hosil qiladi. Shuning uchun yo'nalish
 * teskari: `CustomerBotAiModule` ishga tushganda o'z ishlovchisini shu yerga
 * yozadi. Ishlovchi yo'q (modul ulanmagan) — `null`, bot shablon javob beradi.
 */
/** Bot tomonida AI'gacha yetmagan savol (ma'lumot yig'ilmadi) — iz uchun. */
export type CustomerBotAiSkipLogger = (
  q: Omit<CustomerBotAiQuestion, 'facts'>,
  detail: string,
) => Promise<void>;

/** Mijozning ovozli xabari — fayl faqat chegaradan o'tgach yuklanadi. */
export type CustomerVoiceInput = {
  companyId: string;
  chatId: string;
  customerId: string | null;
  channel: 'telegram' | 'instagram' | 'kabinet';
  mimeType: string;
  locale: 'uz' | 'ru';
  load: () => Promise<Buffer | null>;
};
/** Mijozning rasmi: turi fayl boshidan aniqlanadi. */
export type CustomerPhotoInput = Omit<
  CustomerVoiceInput,
  'mimeType' | 'locale'
>;
export type CustomerPhotoHandler = (
  v: CustomerPhotoInput,
) => Promise<string | null>;
/** Matn yoki `null` (chegara, kalit yo'q, tushunarsiz) — sabab jurnalda. */
export type CustomerVoiceHandler = (
  v: CustomerVoiceInput,
) => Promise<string | null>;

/** Operatorga qoralama va mazmun (`lead-brief-rules.ts`). */
export type LeadBriefInput = {
  companyId: string;
  services: BriefService[];
  rows: BriefRow[];
  /** So'rov formasi yuborilgan payt: kun faqat undan KEYINGI gapdan olinadi. */
  submittedAt: Date | null;
  locale: string;
  now: Date;
};
export type LeadBriefHandler = (q: LeadBriefInput) => Promise<LeadBrief | null>;

@Injectable()
export class CustomerBotAiBridge {
  private handler: CustomerBotAiHandler | null = null;
  private skipLogger: CustomerBotAiSkipLogger | null = null;

  private voiceHandler: CustomerVoiceHandler | null = null;
  private photoHandler: CustomerPhotoHandler | null = null;
  private briefHandler: LeadBriefHandler | null = null;

  register(
    handler: CustomerBotAiHandler,
    skipLogger?: CustomerBotAiSkipLogger,
    voiceHandler?: CustomerVoiceHandler,
    photoHandler?: CustomerPhotoHandler,
    briefHandler?: LeadBriefHandler,
  ): void {
    this.briefHandler = briefHandler ?? null;
    this.photoHandler = photoHandler ?? null;
    this.voiceHandler = voiceHandler ?? null;
    this.handler = handler;
    this.skipLogger = skipLogger ?? null;
  }

  /** Rahbar «Oxirgi savollar» da sababni ko'rsin. Xatosi e'tiborsiz. */
  async skipped(
    q: Omit<CustomerBotAiQuestion, 'facts'>,
    detail: string,
  ): Promise<void> {
    await this.skipLogger?.(q, detail).catch(() => undefined);
  }

  /** Ovozli xabar matni. Hech qachon yiqilmaydi: bo'lmasa `null`. */
  async hear(v: CustomerVoiceInput): Promise<string | null> {
    return this.voiceHandler ? this.voiceHandler(v).catch(() => null) : null;
  }

  /** Rasm tavsifi. Bo'lmasa `null` — rasm operatorga boradi. */
  async look(v: CustomerPhotoInput): Promise<string | null> {
    return this.photoHandler ? this.photoHandler(v).catch(() => null) : null;
  }

  async brief(q: LeadBriefInput): Promise<LeadBrief | null> {
    return this.briefHandler ? this.briefHandler(q) : null;
  }

  async ask(q: CustomerBotAiQuestion): Promise<CustomerBotAiAnswer> {
    return this.handler ? this.handler(q) : null;
  }
}
