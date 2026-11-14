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
  acceptCustomerAnswer,
  CUSTOMER_AI_HISTORY_TURNS,
  CUSTOMER_AI_LOG_DAYS,
  customerAiLimitBlock,
  customerAiSchema,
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
    this.bridge.register((q) => this.answer(q));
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
    } catch {
      // AI o'chiq (super admin) yoki o'z kaliti kiritilmagan — shablon.
      return null;
    }
    if (!config) return null;
    // Cleanet kalitida oylik hisob tugagan — mijoz boti ham to'xtaydi.
    if (
      config.keySource === 'platform' &&
      (await this.usage.budgetExhausted(q.companyId).catch(() => false))
    ) {
      return null;
    }

    const history = await this.history(q.companyId, q.chatId);
    try {
      const result = await this.llm.generateJson({
        llm: config,
        systemInstruction: systemPrompt(q.facts),
        userText: q.question,
        history,
        responseSchema: customerAiSchema(q.facts.services.map((s) => s.id)),
        maxOutputTokens: 2048,
      });
      await this.usage.recordCustomerBot(
        q.companyId,
        result.model,
        result.usage,
        config.keySource,
      );
      const reply = acceptCustomerAnswer(
        result.data ?? {},
        q.facts,
        q.question,
      );
      await this.log(
        q,
        reply ? 'answered' : 'rejected',
        reply?.answer ?? null,
        reply?.intent ?? null,
      );
      if (!reply) {
        this.logger.warn('Mijoz boti AI: javob tekshiruvdan o‘tmadi — shablon');
      }
      return reply;
    } catch (err) {
      this.logger.warn(`Mijoz boti AI: model xatosi — ${String(err)}`);
      await this.log(q, 'failed', null, null);
      const reason = llmFailureReason(err);
      if (config.keySource === 'own' && reason && reason !== 'other') {
        await this.usage
          .notifyOwnKeyFailure(q.companyId, reason)
          .catch(() => undefined);
      }
      return null;
    }
  }

  /**
   * Oxirgi 24 soatdagi savollar (chegara «kunlik» — siljuvchi sutka:
   * mintaqasiz `created_at` bilan kun chegarasini hisoblash shart emas).
   * Chegaraga tushganlar sanalmaydi — ular model chaqirmagan.
   */
  private async countsToday(
    companyId: string,
    chatId: string,
  ): Promise<{ chatToday: number; companyToday: number }> {
    const [row] = await this.repo.query<
      Array<{ chat_today: number; company_today: number }>
    >(
      `SELECT COUNT(*) FILTER (WHERE chat_id = $2)::int AS chat_today,
              COUNT(*)::int AS company_today
         FROM customer_bot_ai_messages
        WHERE company_id = $1 AND outcome <> 'limit'
          AND created_at > now() - interval '24 hours'`,
      [companyId, chatId],
    );
    return {
      chatToday: Number(row?.chat_today ?? 0),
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
    q: CustomerBotAiQuestion,
    outcome: CustomerBotAiOutcome,
    answer: string | null,
    intent: string | null,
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
