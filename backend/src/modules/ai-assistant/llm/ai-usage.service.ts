import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { AiUsageDay } from '../../../entities/ai-usage-day.entity';
import { PlatformSettingsService } from '../../platform-settings/platform-settings.service';
import { AI_LIMIT_MESSAGES, aiLimitBlock } from './ai-usage-rules';
import { estimateCostUsd, priceFor } from './llm-pricing';
import type { LlmUsage } from './llm.types';

export type AiUsageRow = {
  companyId: string;
  companyName: string;
  questions: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

/**
 * AI sarfi: savoldan OLDIN chegara, javobdan KEYIN sanoq.
 *
 * Super admin chegaralanmaydi (platformaniki, sozlash va sinov uchun).
 * Keshdan berilgan javob sanalmaydi — u modelga bormaydi. Sanoq yozilmasa
 * javob yiqilmaydi: chegara — himoya, javobning sharti emas.
 */
@Injectable()
export class AiUsageService {
  private readonly logger = new Logger(AiUsageService.name);

  constructor(
    @InjectRepository(AiUsageDay)
    private readonly repo: Repository<AiUsageDay>,
    private readonly platform: PlatformSettingsService,
  ) {}

  async assertWithinLimits(user: AuthUser): Promise<void> {
    if (user.role === UserRole.SUPER_ADMIN || !user.companyId) return;
    const { limits } = await this.platform.getAiLimits();
    const today = businessDateKey(new Date());
    const monthStart = `${today.slice(0, 7)}-01`;

    const [row] = await this.repo.query<
      Array<{
        company_today: number;
        user_today: number;
        company_month_usd: number;
      }>
    >(
      `SELECT
         COALESCE(SUM(questions) FILTER (WHERE day = $3), 0)::int AS company_today,
         COALESCE(SUM(questions) FILTER (WHERE day = $3 AND user_id = $2), 0)::int AS user_today,
         COALESCE(SUM(cost_usd), 0)::float AS company_month_usd
       FROM ai_usage_days
       WHERE company_id = $1 AND day >= $4`,
      [user.companyId, this.userId(user), today, monthStart],
    );

    const block = aiLimitBlock(limits, {
      companyToday: Number(row?.company_today ?? 0),
      userToday: Number(row?.user_today ?? 0),
      companyMonthUsd: Number(row?.company_month_usd ?? 0),
    });
    if (block) {
      throw new HttpException(
        { message: AI_LIMIT_MESSAGES[block], code: 'AI_LIMIT', reason: block },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Narxni hisoblaydi (jurnal uchun ham qaytaradi) va kunlik qatorni oshiradi. */
  async record(
    user: AuthUser,
    model: string,
    usage: LlmUsage | null,
  ): Promise<number | null> {
    const { priceOverride } = await this.platform.getAiLimits();
    const cost = usage
      ? estimateCostUsd(usage, priceFor(model, priceOverride))
      : null;
    if (!user.companyId) return cost;
    try {
      await this.repo.query(
        `INSERT INTO ai_usage_days
           (company_id, user_id, day, questions, input_tokens, output_tokens, cost_usd)
         VALUES ($1, $2, $3, 1, $4, $5, $6)
         ON CONFLICT (company_id, user_id, day) DO UPDATE SET
           questions = ai_usage_days.questions + 1,
           input_tokens = ai_usage_days.input_tokens + EXCLUDED.input_tokens,
           output_tokens = ai_usage_days.output_tokens + EXCLUDED.output_tokens,
           cost_usd = ai_usage_days.cost_usd + EXCLUDED.cost_usd`,
        [
          user.companyId,
          this.userId(user),
          businessDateKey(new Date()),
          usage?.inputTokens ?? 0,
          usage?.outputTokens ?? 0,
          cost ?? 0,
        ],
      );
    } catch (err) {
      this.logger.warn(`AI sarfi yozilmadi: ${String(err)}`);
    }
    return cost;
  }

  /** Super admin: oy bo'yicha korxonalar sarfi (ko'pdan kamga). */
  async monthly(month?: string): Promise<{
    month: string;
    rows: AiUsageRow[];
  }> {
    const key = /^\d{4}-\d{2}$/.test(month ?? '')
      ? (month as string)
      : businessDateKey(new Date()).slice(0, 7);
    const rows = await this.repo.query<
      Array<{
        company_id: string;
        company_name: string;
        questions: number;
        input_tokens: string;
        output_tokens: string;
        cost_usd: number;
      }>
    >(
      `SELECT u.company_id, c.name AS company_name,
              SUM(u.questions)::int AS questions,
              SUM(u.input_tokens)::bigint AS input_tokens,
              SUM(u.output_tokens)::bigint AS output_tokens,
              SUM(u.cost_usd)::float AS cost_usd
         FROM ai_usage_days u
         JOIN companies c ON c.id = u.company_id
        WHERE u.day >= ($1 || '-01')::date
          AND u.day < (($1 || '-01')::date + interval '1 month')
        GROUP BY u.company_id, c.name
        ORDER BY cost_usd DESC, questions DESC`,
      [key],
    );
    return {
      month: key,
      rows: rows.map((r) => ({
        companyId: r.company_id,
        companyName: r.company_name,
        questions: Number(r.questions),
        inputTokens: Number(r.input_tokens),
        outputTokens: Number(r.output_tokens),
        costUsd: Number(r.cost_usd),
      })),
    };
  }

  private userId(user: AuthUser): string {
    return user.userId || user.sub;
  }
}
