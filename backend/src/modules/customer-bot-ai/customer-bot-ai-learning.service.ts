import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CUSTOMER_BOT_FAQ_A_MAX,
  CUSTOMER_BOT_FAQ_MAX,
  CUSTOMER_BOT_FAQ_Q_MAX,
  sanitizeCustomerBotSettings,
} from '../../common/settings/customer-bot';
import { Company } from '../../entities/company.entity';
import { CustomerBotAiSuggestion } from '../../entities/customer-bot-ai-suggestion.entity';
import { CompanyAiSettingsService } from '../ai-assistant/company-ai/company-ai-settings.service';
import { AiUsageService } from '../ai-assistant/llm/ai-usage.service';
import { LlmClient } from '../ai-assistant/llm/llm.client';
import {
  isLearnable,
  judgeSuggestions,
  LEARN_DAYS,
  LEARN_MANUAL_COOLDOWN_MINUTES,
  LEARN_MAX_PAIRS,
  LEARN_PENDING_MAX,
  learningSchema,
  learningSystemPrompt,
  learningUserText,
  type LearnPair,
} from './customer-bot-ai-learning-rules';

export type LearnRunResult =
  | { status: 'created'; count: number }
  | { status: 'nothing' | 'too_many_pending' | 'ai_off' | 'cooldown' };

export type CustomerBotAiSuggestionRow = {
  id: string;
  question: string;
  answer: string;
  examples: { question: string; answer: string | null }[];
  hits: number;
  createdAt: string;
};

/**
 * AI O'RGANISH halqasi (rahbar qarori 2026-11-30: «rahbar tasdiqlaydi»).
 * Kuniga bir marta: AI bilmagan savollar va operatorning suhbatdagi javoblari
 * → model savol-javob QORALAMASI tayyorlaydi → rahbar «AI javoblari» da
 * tasdiqlaydi / tahrirlaydi / rad etadi → tasdiqlangani `ai.faq` ga.
 *
 * Javob beruvchi servisdan (`CustomerBotAiService`) ATAYLAB alohida: u faqat
 * o'z jurnaliga yozadi (guard), bu esa korxona sozlamasiga yozadi.
 */
@Injectable()
export class CustomerBotAiLearningService {
  private readonly logger = new Logger(CustomerBotAiLearningService.name);

  constructor(
    private readonly companyAi: CompanyAiSettingsService,
    private readonly llm: LlmClient,
    private readonly usage: AiUsageService,
    @InjectRepository(CustomerBotAiSuggestion)
    private readonly repo: Repository<CustomerBotAiSuggestion>,
  ) {}

  /** Har kuni 04:20 (Toshkent) — AI yoqilgan korxonalar, ketma-ket. */
  @Cron('20 4 * * *', { timeZone: 'Asia/Tashkent' })
  async daily(): Promise<void> {
    const rows: { id: string }[] = await this.repo.query(
      `SELECT id FROM companies
        WHERE (customer_bot_settings -> 'ai' ->> 'enabled') = 'true'`,
    );
    for (const { id } of rows) {
      await this.run(id).catch((err: unknown) =>
        this.logger.warn(`AI o'rganish (${id}): ${String(err)}`),
      );
    }
  }

  /** «Hozir tahlil qilish» — rahbar tugmasi, soatiga bir marta. */
  async runNow(companyId: string): Promise<LearnRunResult> {
    const bucket = Math.floor(
      Date.now() / (LEARN_MANUAL_COOLDOWN_MINUTES * 60_000),
    );
    const res: unknown = await this.repo.query(
      `INSERT INTO notification_reminders (company_id, reminder_key)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id`,
      [companyId, `aiLearn:${bucket}`],
    );
    if (!rowsOf(res).length) return { status: 'cooldown' };
    return this.run(companyId);
  }

  async run(companyId: string): Promise<LearnRunResult> {
    const pending = await this.repo.count({
      where: { companyId, status: 'pending' },
    });
    if (pending >= LEARN_PENDING_MAX) return { status: 'too_many_pending' };
    const pairs = (await this.collect(companyId))
      .filter(isLearnable)
      .slice(0, LEARN_MAX_PAIRS);
    if (pairs.length === 0) return { status: 'nothing' };

    let config;
    try {
      config = await this.companyAi.resolveLlmConfig(companyId, 'customer_bot_ai');
    } catch {
      return { status: 'ai_off' };
    }
    if (!config) return { status: 'ai_off' };

    const known = await this.knownQuestions(companyId);
    const company: { name: string }[] = await this.repo.query(
      `SELECT name FROM companies WHERE id = $1`,
      [companyId],
    );
    const result = await this.llm.generateJson({
      llm: config,
      systemInstruction: learningSystemPrompt(company[0]?.name ?? ''),
      userText: learningUserText(pairs, known),
      responseSchema: learningSchema(),
      maxOutputTokens: 4096,
      timeoutMs: 60_000,
      lowThinking: true,
    });
    await this.usage.recordCustomerBot(
      companyId,
      result.model,
      result.usage,
      config.keySource,
    );
    const items = judgeSuggestions(result.data, pairs, known);
    if (items.length === 0) return { status: 'nothing' };
    await this.repo.save(
      items.map((s) =>
        this.repo.create({
          companyId,
          question: s.question,
          answer: s.answer,
          examples: s.examples,
          hits: s.hits,
          status: 'pending',
        }),
      ),
    );
    return { status: 'created', count: items.length };
  }

  /**
   * O'rganish materiali (oxirgi `LEARN_DAYS` kun):
   *  1) operator Cleanet'dan yozgan javob + undan oldingi mijoz xabarlari
   *     (Telegram va Instagram) — bilim manbai;
   *  2) AI javob bera olmagan / operatorga o'tkazgan savol — javobsiz
   *     (rahbar javobni o'zi yozadi).
   */
  private async collect(companyId: string): Promise<LearnPair[]> {
    const telegram: { question: string; answer: string }[] =
      await this.repo.query(
        `SELECT q.text AS question, o.text AS answer
           FROM telegram_chat_messages o
           CROSS JOIN LATERAL (
             SELECT string_agg(i.text, E'\\n' ORDER BY i.sent_at) AS text
               FROM telegram_chat_messages i
              WHERE i.company_id = o.company_id AND i.chat_id = o.chat_id
                AND i.direction = 'in'
                AND i.sent_at < o.sent_at
                AND i.sent_at > o.sent_at - interval '24 hours'
                AND i.sent_at > COALESCE((
                  SELECT max(p.sent_at) FROM telegram_chat_messages p
                   WHERE p.company_id = o.company_id AND p.chat_id = o.chat_id
                     AND p.direction = 'out' AND p.sent_at < o.sent_at
                ), '-infinity'::timestamptz)
           ) q
          WHERE o.company_id = $1 AND o.direction = 'out' AND o.by_ai = false
            AND o.sent_by_id IS NOT NULL
            AND o.sent_at > now() - ($2 || ' days')::interval
            AND q.text IS NOT NULL
          ORDER BY o.sent_at DESC
          LIMIT $3`,
        [companyId, String(LEARN_DAYS), LEARN_MAX_PAIRS],
      );
    const instagram: { question: string; answer: string }[] =
      await this.repo.query(
        `SELECT q.text AS question, o.text AS answer
           FROM instagram_messages o
           CROSS JOIN LATERAL (
             SELECT string_agg(i.text, E'\\n' ORDER BY i.sent_at) AS text
               FROM instagram_messages i
              WHERE i.company_id = o.company_id
                AND i.ig_account_id = o.ig_account_id AND i.igsid = o.igsid
                AND i.direction = 'in' AND i.text IS NOT NULL
                AND i.sent_at < o.sent_at
                AND i.sent_at > o.sent_at - interval '24 hours'
                AND i.sent_at > COALESCE((
                  SELECT max(p.sent_at) FROM instagram_messages p
                   WHERE p.company_id = o.company_id
                     AND p.ig_account_id = o.ig_account_id AND p.igsid = o.igsid
                     AND p.direction = 'out' AND p.sent_at < o.sent_at
                ), '-infinity'::timestamptz)
           ) q
          WHERE o.company_id = $1 AND o.direction = 'out' AND o.by_ai = false
            AND o.text IS NOT NULL
            AND o.sent_at > now() - ($2 || ' days')::interval
            AND q.text IS NOT NULL
          ORDER BY o.sent_at DESC
          LIMIT $3`,
        [companyId, String(LEARN_DAYS), LEARN_MAX_PAIRS],
      );
    const unanswered: { question: string }[] = await this.repo.query(
      `SELECT DISTINCT ON (lower(question)) question
         FROM customer_bot_ai_messages
        WHERE company_id = $1
          AND created_at > now() - ($2 || ' days')::interval
          AND (outcome IN ('rejected', 'failed') OR intent = 'operator')
        ORDER BY lower(question), created_at DESC
        LIMIT 20`,
      [companyId, String(LEARN_DAYS)],
    );
    return [
      ...telegram,
      ...instagram,
      ...unanswered.map((u) => ({ question: u.question, answer: null })),
    ];
  }

  /** Takrorlanmasin: mavjud savol-javob va 90 kunlik takliflar (rad etilgani ham). */
  private async knownQuestions(companyId: string): Promise<string[]> {
    const rows: { settings: unknown }[] = await this.repo.query(
      `SELECT customer_bot_settings AS settings FROM companies WHERE id = $1`,
      [companyId],
    );
    const faq = sanitizeCustomerBotSettings(rows[0]?.settings).ai.faq;
    const past: { question: string }[] = await this.repo.query(
      `SELECT question FROM customer_bot_ai_suggestions
        WHERE company_id = $1 AND created_at > now() - interval '90 days'`,
      [companyId],
    );
    return [...faq.map((f) => f.q), ...past.map((p) => p.question)];
  }

  async list(companyId: string): Promise<CustomerBotAiSuggestionRow[]> {
    const rows = await this.repo.find({
      where: { companyId, status: 'pending' },
      order: { hits: 'DESC', createdAt: 'DESC' },
      take: 50,
    });
    return rows.map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      examples: r.examples ?? [],
      hits: r.hits,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Tasdiqlash — rahbar tahrirlagan matn bilan `ai.faq` oxiriga. Korxona
   * qatori qulflanadi: shu payt sozlama saqlansa ham savol-javob yo'qolmasin.
   */
  async approve(
    companyId: string,
    userId: string | null,
    id: string,
    input: { question?: unknown; answer?: unknown },
  ): Promise<{ faq: { q: string; a: string }[] }> {
    const q = text(input.question, CUSTOMER_BOT_FAQ_Q_MAX);
    const a = text(input.answer, CUSTOMER_BOT_FAQ_A_MAX);
    if (!q || !a) {
      throw new BadRequestException('Savol va javobni yozing');
    }
    return this.repo.manager.transaction(async (m) => {
      const s = await m.findOne(CustomerBotAiSuggestion, {
        where: { id, companyId, status: 'pending' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!s) throw new NotFoundException('Taklif topilmadi');
      const company = await m.findOne(Company, {
        where: { id: companyId },
        select: ['id', 'customerBotSettings'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!company) throw new NotFoundException('Korxona topilmadi');
      const settings = sanitizeCustomerBotSettings(company.customerBotSettings);
      if (settings.ai.faq.length >= CUSTOMER_BOT_FAQ_MAX) {
        throw new ConflictException(
          `Savol-javoblar to'lgan (${CUSTOMER_BOT_FAQ_MAX} ta) — avval keraksizini o'chiring`,
        );
      }
      const faq = [...settings.ai.faq, { q, a }];
      await m.update(
        Company,
        { id: companyId },
        {
          customerBotSettings: {
            ...(company.customerBotSettings ?? {}),
            ai: { ...settings.ai, faq },
          },
        },
      );
      await m.update(
        CustomerBotAiSuggestion,
        { id },
        {
          status: 'approved',
          question: q,
          answer: a,
          decidedAt: new Date(),
          decidedById: userId,
        },
      );
      return { faq };
    });
  }

  async reject(companyId: string, userId: string | null, id: string) {
    const res = await this.repo.update(
      { id, companyId, status: 'pending' },
      { status: 'rejected', decidedAt: new Date(), decidedById: userId },
    );
    if (!res.affected) throw new NotFoundException('Taklif topilmadi');
    return { ok: true };
  }
}

function text(v: unknown, max: number): string {
  return typeof v === 'string'
    ? v
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
}

function rowsOf(res: unknown): unknown[] {
  if (Array.isArray(res) && Array.isArray(res[0])) return res[0] as unknown[];
  return Array.isArray(res) ? res : [];
}
