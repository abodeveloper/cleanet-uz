import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerBotAiMessage,
  type CustomerBotAiOutcome,
} from '../../entities/customer-bot-ai-message.entity';
import { CompanyAiSettingsService } from '../ai-assistant/company-ai/company-ai-settings.service';
import { AiUsageService } from '../ai-assistant/llm/ai-usage.service';
import { llmFailureReason } from '../ai-assistant/llm/llm-errors';
import { LlmClient } from '../ai-assistant/llm/llm.client';
import type { LlmConfig, LlmTurn } from '../ai-assistant/llm/llm.types';
import {
  CustomerBotAiBridge,
  type CustomerBotAiAnswer,
  type CustomerBotAiQuestion,
} from '../telegram-bot/customer-bot-ai.bridge';
import {
  CUSTOMER_AI_HISTORY_TURNS,
  CUSTOMER_AI_LOG_DAYS,
  CUSTOMER_AI_RETRYABLE,
  CUSTOMER_AI_RETRY_MIN_MS,
  CUSTOMER_AI_TIMEOUT_MS,
  CUSTOMER_AI_TOTAL_BUDGET_MS,
  customerAiLimitBlock,
  customerAiSchema,
  detectReplyLang,
  fallbackReplyLang,
  historyAnswerText,
  judgeCustomerAnswer,
  retryInstruction,
  systemPrompt,
} from './customer-bot-ai-rules';

/**
 * Mijoz botidagi AI — MODEL tomoni: chegara, xotira, chaqiruv, tekshiruv,
 * sarf va jurnal. Bot bilan `CustomerBotAiBridge` orqali bog'lanadi.
 *
 * Model faqat `LlmClient` orqali (xodim yordamchisi bilan bir provayder va
 * kalit — `resolveLlmConfig`). Sarf `ai_usage_days` da «Mijoz boti» qatori
 * (`recordCustomerBot`). Hech qanday biznes jadvaliga YOZMAYDI — faqat o'z
 * jurnaliga (guard tekshiradi). Javob keshlanmaydi: unda shaxsiy ma'lumot.
 */
@Injectable()
export class CustomerBotAiService implements OnModuleInit {
  private readonly logger = new Logger(CustomerBotAiService.name);

  constructor(
    private readonly bridge: CustomerBotAiBridge,
    private readonly companyAi: CompanyAiSettingsService,
    private readonly llm: LlmClient,
    private readonly usage: AiUsageService,
    @InjectRepository(CustomerBotAiMessage)
    private readonly repo: Repository<CustomerBotAiMessage>,
  ) {}

  onModuleInit(): void {
    this.bridge.register(
      (q) => this.answer(q),
      (q, detail) => this.log(q, 'skipped', null, null, detail),
    );
  }

  async answer(q: CustomerBotAiQuestion): Promise<CustomerBotAiAnswer> {
    const block = customerAiLimitBlock({
      linked: !!q.customerId,
      ...(await this.countsToday(q.companyId, q.chatId)),
    });
    if (block) return 'limit';

    let config: LlmConfig | null;
    try {
      config = await this.companyAi.resolveLlmConfig(q.companyId);
    } catch (err) {
      // AI o'chiq (super admin) yoki o'z kaliti kiritilmagan — shablon.
      await this.log(q, 'skipped', null, null, `config: ${errText(err)}`);
      return null;
    }
    if (!config) {
      await this.log(q, 'skipped', null, null, 'config: AI sozlanmagan');
      return null;
    }
    // Cleanet kalitida oylik hisob tugagan — mijoz boti ham to'xtaydi.
    if (
      config.keySource === 'platform' &&
      (await this.usage.budgetExhausted(q.companyId).catch(() => false))
    ) {
      await this.log(
        q,
        'skipped',
        null,
        null,
        'budget: oylik AI hisobi tugagan',
      );
      return null;
    }

    const history = await this.history(q.companyId, q.chatId);
    // Mijozning shu suhbatdagi so'zlari — raqam va manzil faqat shundan.
    const customerText = [
      ...history.filter((h) => h.role === 'user').map((h) => h.text),
      q.question,
    ].join('\n');
    // Avvalgi javoblarimiz allaqachon tekshirilgan (taxmin ham ichida).
    const priorAnswers = history
      .filter((h) => h.role === 'assistant')
      .map((h) => h.text)
      .join('\n');
    // Javob tili — shu xabardan; harf bo'lmasa («3x4?») suhbatdagi oxirgi
    // xabardan, u ham bo'lmasa bot tilidan.
    const replyLang =
      detectReplyLang(q.question) ??
      [...history]
        .reverse()
        .filter((h) => h.role === 'user')
        .map((h) => detectReplyLang(h.text))
        .find((l) => l != null) ??
      fallbackReplyLang(q.facts.locale);
    const startedAt = Date.now();
    let firstReject: string | null = null;
    let firstRejectDetail = '';
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const left = CUSTOMER_AI_TOTAL_BUDGET_MS - (Date.now() - startedAt);
        const timeoutMs = Math.min(CUSTOMER_AI_TIMEOUT_MS, left);
        const result = await this.llm.generateJson({
          llm: config,
          systemInstruction: systemPrompt(q.facts, replyLang),
          // Qayta urinishda — nega rad etilgani (faqat modelga).
          userText: firstReject
            ? `${q.question}\n\n${firstReject}`
            : q.question,
          history,
          responseSchema: customerAiSchema(q.facts.services.map((s) => s.id)),
          maxOutputTokens: 2048,
          // O'ylovchi model uzun o'zbekcha javobni 12 s (standart) ga
          // sig'dira olmasdi — har savol «Vaqt tugadi» bo'lib yiqilardi.
          timeoutMs,
          // Bepul tarifda kvota model bo'yicha — 3 ta model rad etsa ham
          // keyingilari sinaladi (xodim chati kabi).
          loopBudgetMs: timeoutMs,
          // Mijoz savoli oddiy — chuqur o'ylash kerak emas (12 s → tezroq).
          lowThinking: true,
        });
        await this.usage.recordCustomerBot(
          q.companyId,
          result.model,
          result.usage,
          config.keySource,
        );
        const judged = judgeCustomerAnswer(
          result.data ?? {},
          q.facts,
          q.question,
          customerText,
          priorAnswers,
          replyLang,
        );
        if ('reply' in judged) {
          await this.log(
            q,
            'answered',
            historyAnswerText(judged.reply, replyLang === 'ru' ? 'ru' : 'uz'),
            judged.reply.intent,
            firstReject ? `retried: ${firstRejectDetail}` : null,
          );
          return { ...judged.reply, lang: replyLang };
        }
        const detail = `${judged.reject}${judged.detail ? `: ${judged.detail}` : ''}`;
        this.logger.warn(`Mijoz boti AI: javob rad etildi — ${detail}`);
        const canRetry =
          attempt === 0 &&
          CUSTOMER_AI_RETRYABLE.includes(judged.reject) &&
          CUSTOMER_AI_TOTAL_BUDGET_MS - (Date.now() - startedAt) >=
            CUSTOMER_AI_RETRY_MIN_MS;
        if (!canRetry) {
          await this.log(
            q,
            'rejected',
            null,
            null,
            firstReject ? `${firstRejectDetail} → ${detail}` : detail,
          );
          return null;
        }
        firstReject = retryInstruction(judged.reject, judged.detail);
        firstRejectDetail = detail;
      }
      return null;
    } catch (err) {
      this.logger.warn(`Mijoz boti AI: model xatosi — ${String(err)}`);
      await this.log(q, 'failed', null, null, `model: ${errText(err)}`);
      const reason = llmFailureReason(err);
      if (config.keySource === 'own' && reason && reason !== 'other') {
        await this.usage
          .notifyOwnKeyFailure(q.companyId, reason)
          .catch(() => undefined);
      }
      return null;
    }
  }

  /** Rahbar uchun: oxirgi savollar va har birining natijasi/sababi. */
  async recent(companyId: string): Promise<CustomerBotAiRecentRow[]> {
    const rows = await this.repo.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
      take: 15,
      select: ['id', 'question', 'answer', 'outcome', 'detail', 'createdAt'],
    });
    return rows.map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      outcome: r.outcome,
      detail: r.detail,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Oxirgi 24 soatdagi savollar (chegara «kunlik» — siljuvchi sutka:
   * mintaqasiz `created_at` bilan kun chegarasini hisoblash shart emas).
   * Chegaraga tushganlar sanalmaydi — ular model chaqirmagan.
   * Mijoz (chat) chegarasiga faqat JAVOB OLGAN savoli sanaladi: model
   * yiqilgani yoki javob rad etilgani bizdagi gap, mijozning savolini
   * yemasin. Korxona chegarasi esa har model chaqiruvini sanaydi — pul.
   */
  private async countsToday(
    companyId: string,
    chatId: string,
  ): Promise<{
    chatToday: number;
    chatAttempts: number;
    companyToday: number;
  }> {
    const [row] = await this.repo.query<
      Array<{
        chat_today: number;
        chat_attempts: number;
        company_today: number;
      }>
    >(
      `SELECT COUNT(*) FILTER (WHERE chat_id = $2 AND outcome = 'answered')::int AS chat_today,
              COUNT(*) FILTER (WHERE chat_id = $2)::int AS chat_attempts,
              COUNT(*)::int AS company_today
         FROM customer_bot_ai_messages
        WHERE company_id = $1 AND outcome NOT IN ('limit', 'skipped')
          AND created_at > now() - interval '24 hours'`,
      [companyId, chatId],
    );
    return {
      chatToday: Number(row?.chat_today ?? 0),
      chatAttempts: Number(row?.chat_attempts ?? 0),
      companyToday: Number(row?.company_today ?? 0),
    };
  }

  /** Shu chatning yaqin (2 soat) javob berilgan savollari — suhbat davomi. */
  private async history(companyId: string, chatId: string): Promise<LlmTurn[]> {
    const rows = await this.repo.query<
      Array<{ question: string; answer: string }>
    >(
      `SELECT question, answer FROM customer_bot_ai_messages
        WHERE company_id = $1 AND chat_id = $2 AND outcome = 'answered'
          AND created_at > now() - interval '2 hours'
        ORDER BY created_at DESC
        LIMIT $3`,
      [companyId, chatId, CUSTOMER_AI_HISTORY_TURNS],
    );
    return rows.reverse().flatMap((r) => [
      { role: 'user' as const, text: r.question },
      { role: 'assistant' as const, text: r.answer },
    ]);
  }

  private async log(
    q: Pick<
      CustomerBotAiQuestion,
      'companyId' | 'chatId' | 'customerId' | 'question'
    >,
    outcome: CustomerBotAiOutcome,
    answer: string | null,
    intent: string | null,
    detail: string | null,
  ): Promise<void> {
    try {
      await this.repo.insert({
        companyId: q.companyId,
        chatId: q.chatId,
        customerId: q.customerId,
        question: q.question,
        answer,
        intent,
        outcome,
        detail: detail?.slice(0, 400) ?? null,
      });
    } catch (err) {
      this.logger.warn(`Mijoz boti AI jurnali yozilmadi: ${String(err)}`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpired(): Promise<void> {
    await this.repo.query(
      `DELETE FROM customer_bot_ai_messages
        WHERE created_at < now() - ($1 || ' days')::interval`,
      [String(CUSTOMER_AI_LOG_DAYS)],
    );
  }
}

export type CustomerBotAiRecentRow = {
  id: string;
  question: string;
  answer: string | null;
  outcome: CustomerBotAiOutcome;
  detail: string | null;
  createdAt: string;
};

/** Xato matni — kalit sizib chiqmasin (Gemini xatosida URL'da `key=` bo'lishi mumkin). */
function errText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/key=[^&\s]+/gi, 'key=***').slice(0, 300);
}
