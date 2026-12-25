import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, Repository } from 'typeorm';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { AiAssistantLog } from '../../entities/ai-assistant-log.entity';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import type { AiAssistantLogsQueryDto } from './dto/ai-assistant-logs-query.dto';
import { ASK_CANCELLED_TEXT } from './tools/assistant-tool-loop';
import { redactPii } from './tools/assistant-message.util';

export type LogAskInput = {
  user: AuthUser;
  message: string;
  pagePath?: string | null;
  locale?: string | null;
  success: boolean;
  model?: string | null;
  latencyMs?: number | null;
  sources?: string[] | null;
  answer?: string | null;
  retrievalMode?: string | null;
  errorMessage?: string | null;
  provider?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  costUsd?: number | null;
};

const FAILED_SQL =
  '(l.success = false AND l.error_message IS DISTINCT FROM :cancelled)';

/** 👎 qo'yilgan jurnal yozuvlari kamida shuncha kun saqlanadi. */
export const DISLIKED_KEEP_DAYS = 60;

@Injectable()
export class AiAssistantLogService {
  private readonly logger = new Logger(AiAssistantLogService.name);

  constructor(
    @InjectRepository(AiAssistantLog)
    private readonly repo: Repository<AiAssistantLog>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly platformSettings: PlatformSettingsService,
  ) {}

  /** Jurnal yozuvi id'si (👍/👎 shunga bog'lanadi); yozilmasa `null`. */
  async logAsk(input: LogAskInput): Promise<string | null> {
    try {
      const row = this.repo.create({
        companyId: input.user.companyId,
        userId: input.user.userId || input.user.sub,
        userRole: input.user.role,
        pagePath: input.pagePath?.slice(0, 200) || null,
        locale: input.locale?.slice(0, 20) || null,
        message: redactPii(input.message.trim()).slice(0, 500),
        success: input.success,
        model: input.model?.slice(0, 80) || null,
        latencyMs: input.latencyMs ?? null,
        sources: input.sources?.length ? input.sources : null,
        answer: redactPii(input.answer?.trim() ?? '').slice(0, 4000) || null,
        retrievalMode: input.retrievalMode?.slice(0, 80) || null,
        errorMessage: input.errorMessage?.slice(0, 500) || null,
        provider: input.provider ?? null,
        inputTokens: input.inputTokens ?? null,
        outputTokens: input.outputTokens ?? null,
        costUsd: input.costUsd == null ? null : String(input.costUsd),
      });
      const saved = await this.repo.save(row);
      return saved.id;
    } catch (err) {
      // Log yozilmasa asosiy so‘rov buzilmasin
      this.logger.warn(`AI log saqlanmadi: ${String(err)}`);
      return null;
    }
  }

  /**
   * Xodim o'z javobini baholaydi — faqat O'Z savoli (boshqa xodimning
   * jurnal yozuviga tegolmaydi). Qayta bosilsa yangilanadi.
   */
  async setFeedback(
    user: AuthUser,
    logId: string,
    rating: 1 | -1,
    note?: string,
  ): Promise<{ ok: boolean }> {
    const res = await this.repo.update(
      {
        id: logId,
        userId: user.userId || user.sub,
        companyId: user.companyId ?? IsNull(),
      },
      {
        feedback: rating,
        feedbackNote:
          rating === -1 && note?.trim()
            ? redactPii(note.trim()).slice(0, 300)
            : null,
        feedbackAt: new Date(),
      },
    );
    return { ok: (res.affected ?? 0) > 0 };
  }

  /**
   * Jonli ma'lumot ishlatilgan javob korxonaning biznes ma'lumotini
   * (qarzdor ismi, summa, buyurtma tafsiloti) o‘z ichiga oladi. Jurnal
   * platforma super adminiga ochiq — shuning uchun bunday javob matni
   * ko‘rsatilmaydi; sifatni baholash uchun qolgan metama'lumot yetarli.
   */
  private hasTenantData(sources: string[] | null): boolean {
    return (sources ?? []).some((s) => s.startsWith('data:'));
  }

  /** Platforma sozlamasidagi muddatdan eski AI savol yozuvlarini o‘chiradi. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeOldLogs(): Promise<void> {
    const row = await this.platformSettings.getOrCreate();
    const days = Math.max(
      0,
      Math.floor(Number(row.aiAssistantLogRetentionDays) || 0),
    );
    if (days === 0) return;

    const cutoff = new Date(Date.now() - days * 24 * 60 * 60_000);
    // 👎 yozuvlari sifatni yaxshilash navbati (super admin «AI nazorat» →
    // «Baho: Yoqmadi») — 7 kunda o'chib ketsa, ko'rib ulgurilmaydi. Ular
    // `DISLIKED_KEEP_DAYS` gacha saqlanadi (2026-12-07). Rad etilgan: ularni
    // umuman o'chirmaslik — javob matni korxona ma'lumoti, cheksiz saqlanmaydi.
    const dislikedCutoff = new Date(
      Date.now() - Math.max(days, DISLIKED_KEEP_DAYS) * 24 * 60 * 60_000,
    );
    const result = await this.repo
      .createQueryBuilder()
      .delete()
      .where('created_at < :cutoff', { cutoff })
      .andWhere(
        '(feedback IS DISTINCT FROM -1 OR created_at < :dislikedCutoff)',
        {
          dislikedCutoff,
        },
      )
      .execute();
    const removed = result.affected ?? 0;
    if (removed > 0) {
      this.logger.log(
        `AI savollar jurnali tozalandi: ${removed} ta (${days} kun)`,
      );
    }
  }

  async findPaginated(query: AiAssistantLogsQueryDto) {
    const { page, limit, skip } = resolvePagination(query);
    const dateRange = resolveDateRange(query);
    const search = query.search?.trim();

    const applyFilters = (
      qb: ReturnType<Repository<AiAssistantLog>['createQueryBuilder']>,
    ) => {
      if (query.companyId) {
        qb.andWhere('l.company_id = :companyId', {
          companyId: query.companyId,
        });
      }
      if (query.rating === 'down') qb.andWhere('l.feedback = -1');
      if (query.rating === 'up') qb.andWhere('l.feedback = 1');
      if (query.rating === 'failed') {
        qb.andWhere(FAILED_SQL, { cancelled: ASK_CANCELLED_TEXT });
      }
      if (dateRange) {
        qb.andWhere('l.created_at BETWEEN :dateFrom AND :dateTo', {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
      if (search) {
        const pattern = `%${search}%`;
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where('l.message ILIKE :pattern', { pattern })
              .orWhere('l.page_path ILIKE :pattern', { pattern })
              .orWhere('l.model ILIKE :pattern', { pattern })
              .orWhere('u.full_name ILIKE :pattern', { pattern })
              .orWhere('c.name ILIKE :pattern', { pattern });
          }),
        );
      }
      return qb;
    };

    const countQb = this.repo.createQueryBuilder('l');
    if (search) {
      countQb
        .leftJoin(User, 'u', 'u.id = l.user_id')
        .leftJoin(Company, 'c', 'c.id = l.company_id');
    }
    const total = await applyFilters(countQb).getCount();

    const listQb = this.repo.createQueryBuilder('l');
    if (search) {
      listQb
        .leftJoin(User, 'u', 'u.id = l.user_id')
        .leftJoin(Company, 'c', 'c.id = l.company_id');
    }
    const rows = await applyFilters(listQb)
      // Xossa nomi: qidiruvda `join` qo'shiladi, `take` + `join` da ustun nomi
      // so'rovni yiqitadi.
      .orderBy('l.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getMany();

    const data = await this.enrichRows(rows);
    return buildPaginatedResult(data, total, page, limit);
  }

  private async enrichRows(rows: AiAssistantLog[]) {
    const companyIds = [
      ...new Set(
        rows
          .map((row) => row.companyId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const companies = companyIds.length
      ? await this.companyRepo.find({
          where: { id: In(companyIds) },
          select: ['id', 'name'],
        })
      : [];
    const companyNameById = new Map(companies.map((c) => [c.id, c.name]));

    const userIds = [
      ...new Set(
        rows.map((row) => row.userId).filter((id): id is string => Boolean(id)),
      ),
    ];
    const users = userIds.length
      ? await this.userRepo.find({
          where: { id: In(userIds) },
          select: ['id', 'fullName'],
        })
      : [];
    const userNameById = new Map(users.map((u) => [u.id, u.fullName]));

    return rows.map((r) => {
      const hidden = this.hasTenantData(r.sources);
      return {
        id: r.id,
        companyId: r.companyId,
        companyName: r.companyId
          ? (companyNameById.get(r.companyId) ?? null)
          : null,
        userId: r.userId,
        userName: r.userId ? (userNameById.get(r.userId) ?? null) : null,
        userRole: r.userRole,
        pagePath: r.pagePath,
        locale: r.locale,
        message: r.message,
        success: r.success,
        model: r.model,
        latencyMs: r.latencyMs,
        sources: r.sources,
        answer: hidden ? null : r.answer,
        answerHidden: hidden,
        retrievalMode: r.retrievalMode,
        errorMessage: r.errorMessage,
        // Baho izohi `setFeedback` da shaxsiy ma'lumotdan tozalangan.
        feedback: r.feedback,
        feedbackNote: r.feedbackNote,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  async stats() {
    const total = await this.repo.count();
    // Xodim o'zi to'xtatgan savol — tizim xatosi emas: «Xatolar» foizini
    // bekorga oshirardi (ro'yxatdagi «Xato» filtrida ham shu qoida).
    const failed = await this.repo
      .createQueryBuilder('l')
      .where(FAILED_SQL, { cancelled: ASK_CANCELLED_TEXT })
      .getCount();
    const disliked = await this.repo.count({ where: { feedback: -1 } });

    const topRaw = await this.repo
      .createQueryBuilder('l')
      .select('LOWER(l.message)', 'message')
      .addSelect('COUNT(*)', 'count')
      .where('l.success = true')
      .groupBy('LOWER(l.message)')
      .orderBy('count', 'DESC')
      .limit(15)
      .getRawMany<{ message: string; count: string }>();

    const byPage = await this.repo
      .createQueryBuilder('l')
      .select("COALESCE(l.page_path, '—')", 'pagePath')
      .addSelect('COUNT(*)', 'count')
      .groupBy('l.page_path')
      .orderBy('count', 'DESC')
      .limit(15)
      .getRawMany<{ pagePath: string; count: string }>();

    return {
      total,
      failed,
      disliked,
      successRate:
        total === 0 ? 100 : Math.round(((total - failed) / total) * 1000) / 10,
      topMessages: topRaw.map((r) => ({
        message: r.message,
        count: Number(r.count),
      })),
      byPage: byPage.map((r) => ({
        pagePath: r.pagePath,
        count: Number(r.count),
      })),
    };
  }
}
