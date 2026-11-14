import { Injectable } from '@nestjs/common';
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
@Injectable()
export class CustomerBotAiBridge {
  private handler: CustomerBotAiHandler | null = null;

  register(handler: CustomerBotAiHandler): void {
    this.handler = handler;
  }

  async ask(q: CustomerBotAiQuestion): Promise<CustomerBotAiAnswer> {
    return this.handler ? this.handler(q) : null;
  }
}
