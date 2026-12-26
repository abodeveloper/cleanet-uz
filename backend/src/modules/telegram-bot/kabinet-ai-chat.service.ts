import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import type { Customer } from '../../entities/customer.entity';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import {
  saysPassedOn,
  cleanQuestion,
  kabinetChatId,
  leadNeedOf,
  type AiOrderPrefill,
  type CustomerAiEstimate,
  type KabinetAiAction,
} from '../customer-bot-ai/customer-bot-ai-rules';
import { CustomerBotAiReplyService } from './customer-bot-ai-reply.service';
import { TelegramChatService } from './telegram-chat.service';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';
import { esc } from './telegram-copy';

/** Kabinet suhbatida mijozga ko'rsatiladigan tarix (kun va xabar). */
export const KABINET_CHAT_DAYS = 30;
export const KABINET_CHAT_MESSAGES = 60;

/** Javob ostidagi tugmalar va forma qoralamasi (`TelegramChatMessage.extra`). */
export type KabinetAnswerExtra = {
  actions: KabinetAiAction[];
  order: AiOrderPrefill | null;
  estimate: CustomerAiEstimate | null;
};

export type KabinetChatMessage = {
  id: string;
  from: 'me' | 'ai' | 'operator';
  text: string;
  at: string;
  /**
   * Faqat OXIRGI xabar AI javobi bo'lsa va u yangi bo'lsa: tugmalar qayta
   * ochilganda ham chiqadi (AI «pastdagi tugmani bosing» deydi). Eski
   * javoblarning tugmasi ko'rsatilmaydi — narx yoki qarz o'zgargan bo'lishi
   * mumkin.
   */
  extra?: KabinetAnswerExtra;
};

/** Oxirgi javob tugmasi shuncha vaqt saqlanadi. */
export const KABINET_EXTRA_TTL_MS = 24 * 3_600_000;

/**
 * Bitta savolning natijasi:
 *  - `answered` — AI javob berdi (`message`, tugmalar, forma qoralamasi);
 *  - `operator` — suhbatni operator olgan (AI to'xtatilgan) — savol unga
 *    yetkazildi, u qo'ng'iroq qiladi;
 *  - `unavailable` — AI javob bera olmadi, operatorga xabar ketdi;
 *  - `limit` — kunlik chegara;
 *  - `off` — AI o'chirilgan (korxona yoki super admin);
 *  - `busy` — oldingi savolga javob hali tayyorlanmoqda.
 */
export type KabinetAiTurn = {
  status: 'answered' | 'operator' | 'unavailable' | 'limit' | 'off' | 'busy';
  message: KabinetChatMessage | null;
  actions: KabinetAiAction[];
  order: AiOrderPrefill | null;
  /** Mijoz aytgan o'lcham (server hisobi) — forma o'lchamlari shundan to'ldiriladi. */
  estimate: CustomerAiEstimate | null;
};

/**
 * Brauzerdagi Kabinet AI suhbati (owner 2026-12-07, «Ha, qur»). Telegram'i
 * yo'q mijoz uchun: bot bilan BIR AI, ma'lumot va murojaat qoidasi
 * (`leadNeedOf`), yozishma `telegram_chat_messages` da `kabinet:<mijoz>`
 * kaliti bilan — operator «Murojaatlar» da suhbatni ko'radi, lekin javobni
 * Telegram orqali yoza olmaydi (`thread().canReply = false`): brauzerga push
 * yo'q, shuning uchun operator QO'NG'IROQ qiladi (mijozning raqami bor).
 *
 * Rad etilgan:
 * - Telegram ichidagi Kabinetda ham chat — suhbat ikki joyga bo'linardi
 *   (2026-11 qarori: «Savol berish» bot suhbatiga qaytaradi);
 * - alohida jadval — «Murojaatlar» suhbat, xotira, operatorga xabar va AI'ni
 *   to'xtatish yo'lini qayta yozish kerak bo'lardi.
 */
@Injectable()
export class KabinetAiChatService {
  private readonly logger = new Logger(KabinetAiChatService.name);
  /** Bir mijoz bir vaqtda bitta savol (model 10–45 s o'ylaydi). */
  private readonly busy = new Set<string>();

  constructor(
    @InjectRepository(TelegramChatMessage)
    private readonly messages: Repository<TelegramChatMessage>,
    private readonly chat: TelegramChatService,
    private readonly replies: CustomerBotAiReplyService,
    private readonly flow: TelegramCustomerFlowService,
  ) {}

  /** Faqat yoqilganmi — mehmonga tugma ko'rsatish uchun (yozishmasiz). */
  isOn(companyId: string): Promise<boolean> {
    return this.flow.aiChatOn(companyId);
  }

  /** Chat yoqilganmi va oxirgi yozishma (eskidan yangiga). */
  async status(
    companyId: string,
    customerId: string,
  ): Promise<{ enabled: boolean; messages: KabinetChatMessage[] }> {
    const enabled = await this.flow.aiChatOn(companyId);
    const rows = await this.messages.find({
      where: {
        companyId,
        chatId: kabinetChatId(customerId),
        sentAt: MoreThan(new Date(Date.now() - KABINET_CHAT_DAYS * 86_400_000)),
      },
      order: { sentAt: 'DESC' },
      take: KABINET_CHAT_MESSAGES,
      select: ['id', 'direction', 'text', 'sentAt', 'byAi', 'extra'],
    });
    const list = rows.reverse().map(toMessage);
    const last = rows[rows.length - 1];
    if (
      last?.byAi &&
      last.extra &&
      Date.now() - last.sentAt.getTime() < KABINET_EXTRA_TTL_MS
    ) {
      list[list.length - 1].extra = last.extra as KabinetAnswerExtra;
    }
    return { enabled, messages: list };
  }

  /** Mikrofon → matn. `null` — eshitilmadi (chegara, shovqin, xato). */
  async voice(input: {
    companyId: string;
    customerId: string;
    audio: Buffer;
    mimeType: string;
    locale: 'uz' | 'ru';
  }): Promise<{ text: string | null }> {
    const { companyId, customerId } = input;
    const chatId = kabinetChatId(customerId);
    return {
      text: await this.replies.hearKabinet({ ...input, chatId, companyId }),
    };
  }

  async ask(input: {
    companyId: string;
    customer: Customer;
    text: string;
    locale: 'uz' | 'ru';
  }): Promise<KabinetAiTurn> {
    const none = { message: null, actions: [], order: null, estimate: null };
    const { companyId, customer } = input;
    const text = cleanQuestion(input.text);
    if (!text) return { status: 'unavailable', ...none };
    if (!(await this.flow.aiChatOn(companyId)))
      return { status: 'off', ...none };
    const chatId = kabinetChatId(customer.id);
    const key = `${companyId}:${chatId}`;
    if (this.busy.has(key)) return { status: 'busy', ...none };
    this.busy.add(key);
    try {
      return await this.answer(companyId, chatId, customer, text, input.locale);
    } finally {
      this.busy.delete(key);
    }
  }

  private async answer(
    companyId: string,
    chatId: string,
    customer: Customer,
    text: string,
    locale: 'uz' | 'ru',
  ): Promise<KabinetAiTurn> {
    const none = { message: null, actions: [], order: null, estimate: null };
    const logged = await this.chat.inbound({
      companyId,
      chatId,
      text,
      customer,
    });
    // Suhbatni operator olgan — AI jim, savol operatorga (botdagi qoida).
    if (logged.operatorHandles && logged.requestId) {
      await this.chat
        .notifyOperator(companyId, logged.requestId, text)
        .catch(() => undefined);
      return { status: 'operator', ...none };
    }

    const reply = await this.replies.kabinetAnswer({
      companyId,
      chatId,
      customer,
      locale,
    });
    const need =
      reply && typeof reply === 'object'
        ? leadNeedOf(reply, {
            existingCustomer: reply.existingCustomer,
            question: reply.question,
          })
        : leadNeedOf(reply);
    let requestId = logged.requestId;
    if (!requestId && need) {
      requestId = await this.chat
        .ensureLead({ companyId, chatId, customer })
        .catch((err: unknown) => {
          this.logger.warn(`Kabinet murojaati ochilmadi: ${String(err)}`);
          return null;
        });
      // «Murojaatlar» da kanal — Kabinet (bot suhbati emas).
      if (requestId) await this.markKabinet(requestId);
      if (requestId && need === 'sales')
        void this.chat
          .notifyAiStarted(companyId, requestId, text)
          .catch(() => undefined);
    }
    if (requestId && reply && typeof reply === 'object') {
      if (
        reply.hadOpenRequest &&
        (reply.intent === 'order' || saysPassedOn(reply.text))
      ) {
        void this.chat
          .notifyOperator(companyId, requestId, reply.question)
          .catch(() => undefined);
      }
      if (reply.intent === 'operator') {
        void this.chat
          .handOff(companyId, requestId, 'operator', reply.question)
          .catch(() => undefined);
      } else {
        void this.chat.clearAiFailure(requestId).catch(() => undefined);
      }
    } else if (
      requestId &&
      (reply === 'limit' || reply === 'unavailable' || !reply)
    ) {
      void this.chat
        .handOff(
          companyId,
          requestId,
          reply === 'limit' ? 'limit' : 'failed',
          text,
        )
        .catch(() => undefined);
    }

    if (reply === null) return { status: 'off', ...none };
    if (reply === 'limit') return { status: 'limit', ...none };
    if (reply === 'unavailable') return { status: 'unavailable', ...none };

    // `outboundAi` HTML'dan matn oladi — oddiy matn buzilmasin.
    const extra: KabinetAnswerExtra = {
      actions: reply.actions,
      order: reply.order,
      estimate: reply.actions.includes('order') ? reply.estimate : null,
    };
    const savedId = await this.chat
      .outboundAi(
        companyId,
        chatId,
        esc(reply.text),
        reply.readAt,
        extra.actions.length ? extra : null,
      )
      .catch(() => null);
    return {
      status: 'answered',
      message: {
        id: savedId ?? `ai-${reply.readAt.getTime()}`,
        from: 'ai',
        text: reply.text,
        at: reply.readAt.toISOString(),
      },
      ...extra,
    };
  }

  private async markKabinet(requestId: string): Promise<void> {
    await this.messages
      .query(
        `UPDATE customer_order_requests SET via = 'app'
          WHERE id = $1 AND source = 'bot_chat' AND via IS NULL`,
        [requestId],
      )
      .catch(() => undefined);
  }
}

function toMessage(m: TelegramChatMessage): KabinetChatMessage {
  return {
    id: m.id,
    from: m.direction === 'in' ? 'me' : m.byAi ? 'ai' : 'operator',
    text: m.text,
    at: m.sentAt.toISOString(),
  };
}
