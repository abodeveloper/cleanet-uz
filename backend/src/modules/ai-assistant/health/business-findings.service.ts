import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { UserRole } from '../../../common/enums';
import { TenantContext } from '../../../common/context/tenant.context';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { BusinessFinding } from '../../../entities/business-finding.entity';
import { Company } from '../../../entities/company.entity';
import {
  resolveHealthRules,
  type HealthRules,
} from '../../../common/settings/health-rules';
import { BusinessHealthService } from './business-health.service';
import {
  HEALTH_AREAS_BY_ROLE,
  SEVERITY_ORDER,
  type HealthArea,
  type HealthFinding,
  type HealthSeverity,
} from './business-health-rules';
import { diffFindings } from './business-findings-rules';
import { BusinessStatsService } from '../analytics/business-stats.service';
import {
  ANOMALY_METRICS,
  ANOMALY_WEEKS,
  anomalyFinding,
  detectAnomaly,
  type AnomalyMetric,
} from '../analytics/anomaly-rules';
import { shiftDay } from '../analytics/business-stats-rules';
import { businessDateKey } from '../../../common/utils/business-time.util';

/** O'qishda qayta tahlil — shundan eski bo'lsa (har ochilishda 15 SQL emas). */
const READ_RESYNC_MS = 10 * 60_000;

export type FindingView = {
  id: string;
  checkId: string;
  area: HealthArea;
  severity: HealthSeverity;
  status: 'open' | 'resolved';
  title: string;
  facts: string[];
  action: string;
  href: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  acknowledgedByName: string | null;
};

/**
 * Topilmalarni `business_findings` ga yozadi va o'qiydi.
 *
 * Tahlil RAHBAR doirasida (hamma soha) bir marta ishlaydi, menejerga esa
 * o'qishda pul sohasi chiqarib tashlanadi — ikki rol ikki xil yozuv
 * yaratmasin. Har soatda va sahifa ochilganda (10 daqiqadan eski bo'lsa).
 */
@Injectable()
export class BusinessFindingsService {
  private readonly logger = new Logger(BusinessFindingsService.name);
  private readonly lastSync = new Map<string, number>();

  constructor(
    @InjectRepository(BusinessFinding)
    private readonly repo: Repository<BusinessFinding>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly health: BusinessHealthService,
    private readonly stats: BusinessStatsService,
  ) {}

  /** Korxona sozlagan tahlil chegaralari (to'liq, defaultlar bilan). */
  async rules(user: AuthUser): Promise<HealthRules> {
    const companyId = this.companyOf(user);
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: { id: true, healthRules: true },
    });
    return resolveHealthRules(company?.healthRules);
  }

  /**
   * Chegaralarni saqlaydi va topilmalarni DARHOL yangi chegara bilan qayta
   * hisoblaydi — aks holda sahifa bir soatgacha eski hukmni ko'rsatardi.
   */
  async saveRules(user: AuthUser, input: unknown): Promise<HealthRules> {
    const companyId = this.companyOf(user);
    const rules = resolveHealthRules(input);
    await this.companyRepo.update({ id: companyId }, { healthRules: rules });
    await this.sync(companyId);
    return rules;
  }

  @Cron(CronExpression.EVERY_HOUR)
  async hourly(): Promise<void> {
    // Platformaning o'z korxonasi (super admin turgan) mijoz emas.
    const companies = await this.db.query<Array<{ id: string }>>(
      `SELECT c.id FROM companies c
        WHERE c.is_active = true
          AND NOT EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.role = 'super_admin')`,
    );
    for (const { id } of companies) {
      try {
        await this.sync(id);
      } catch (err) {
        this.logger.warn(`Topilmalar yangilanmadi (${id}): ${String(err)}`);
      }
    }
  }

  /** Tahlilni ishga tushirib, ochiq topilmalarni yangilaydi; ochiqlarini qaytaradi. */
  async sync(companyId: string): Promise<BusinessFinding[]> {
    const report = await TenantContext.run(
      { companyId, userId: 'system', role: UserRole.COMPANY_ADMIN },
      () => this.health.run(UserRole.COMPANY_ADMIN),
    );
    const anomalies = await this.anomalies(companyId);
    report.findings.push(...anomalies.findings);
    report.failedChecks.push(...anomalies.failed);
    const open = await this.repo.find({ where: { companyId, status: 'open' } });
    const diff = diffFindings(
      open.map((o) => ({
        id: o.id,
        checkId: o.checkId,
        area: o.area as HealthArea,
        severity: o.severity as HealthSeverity,
        acknowledged: Boolean(o.acknowledgedAt),
      })),
      report.findings,
      report.failedChecks,
      report.checkedAreas,
    );
    const now = new Date();

    await this.db.transaction(async (m) => {
      const r = m.getRepository(BusinessFinding);
      if (diff.opened.length) {
        await r.insert(
          diff.opened.map((f) => ({
            companyId,
            checkId: f.id,
            ...this.content(f),
            firstSeenAt: now,
            lastSeenAt: now,
          })),
        );
      }
      for (const c of diff.continued) {
        await r.update(c.id, {
          ...this.content(c.finding),
          lastSeenAt: now,
          ...(c.escalated
            ? { acknowledgedAt: null, acknowledgedById: null }
            : {}),
        });
      }
      if (diff.resolved.length) {
        await r.update(
          { id: In(diff.resolved) },
          { status: 'resolved', resolvedAt: now },
        );
      }
    });
    this.lastSync.set(companyId, Date.now());
    return this.repo.find({ where: { companyId, status: 'open' } });
  }

  async list(
    user: AuthUser,
    status: 'open' | 'resolved',
  ): Promise<FindingView[]> {
    const companyId = this.companyOf(user);
    if (
      status === 'open' &&
      Date.now() - (this.lastSync.get(companyId) ?? 0) > READ_RESYNC_MS
    ) {
      await this.sync(companyId);
    }
    const areas = this.areasOf(user);
    const rows = await this.repo.find({
      where: { companyId, status, area: In(areas) },
      relations: { acknowledgedBy: true },
      order:
        status === 'open' ? { firstSeenAt: 'ASC' } : { resolvedAt: 'DESC' },
      take: status === 'open' ? 100 : 50,
    });
    const views = rows.map((r) => this.view(r));
    if (status === 'open') {
      views.sort(
        (a, b) =>
          SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
          a.firstSeenAt.localeCompare(b.firstSeenAt),
      );
    }
    return views;
  }

  async acknowledge(user: AuthUser, id: string): Promise<FindingView> {
    const companyId = this.companyOf(user);
    const row = await this.repo.findOne({
      where: { id, companyId },
      relations: { acknowledgedBy: true },
    });
    if (!row) throw new NotFoundException('Topilma topilmadi');
    if (!this.areasOf(user).includes(row.area as HealthArea)) {
      throw new ForbiddenException('Bu topilma sizga tegishli emas');
    }
    if (!row.acknowledgedAt) {
      row.acknowledgedAt = new Date();
      row.acknowledgedById = user.userId || user.sub;
      await this.repo.save(row);
    }
    const fresh = await this.repo.findOneOrFail({
      where: { id },
      relations: { acknowledgedBy: true },
    });
    return this.view(fresh);
  }

  /**
   * Kechagi kun g'ayrioddiymi (`anomaly-rules.ts`). Kunlik ko'rsatkichlar
   * olinmasa — hamma anomaliya tekshiruvi «yiqilgan»: ochiq anomaliya
   * topilmalari yopilmaydi (xato «muammo hal bo'ldi» degani emas).
   */
  private async anomalies(
    companyId: string,
  ): Promise<{ findings: HealthFinding[]; failed: string[] }> {
    const metrics = Object.keys(ANOMALY_METRICS) as AnomalyMetric[];
    const yesterday = shiftDay(businessDateKey(new Date()), -1);
    try {
      const days = await this.stats.range(
        companyId,
        shiftDay(yesterday, -ANOMALY_WEEKS * 7),
        yesterday,
      );
      const findings = metrics
        .map((m) => detectAnomaly(days, m))
        .filter((r): r is NonNullable<typeof r> => r !== null)
        .map((r) => anomalyFinding(r, yesterday));
      return { findings, failed: [] };
    } catch (err) {
      this.logger.warn(
        `Anomaliya tekshiruvi yiqildi (${companyId}): ${String(err)}`,
      );
      return { findings: [], failed: metrics.map((m) => `anomaly_${m}`) };
    }
  }

  private content(f: HealthFinding) {
    return {
      area: f.area,
      severity: f.severity,
      title: f.title.slice(0, 300),
      facts: f.facts,
      action: f.action.slice(0, 500),
      href: f.href ?? null,
    };
  }

  private view(r: BusinessFinding): FindingView {
    return {
      id: r.id,
      checkId: r.checkId,
      area: r.area as HealthArea,
      severity: r.severity as HealthSeverity,
      status: r.status as 'open' | 'resolved',
      title: r.title,
      facts: r.facts ?? [],
      action: r.action,
      href: r.href,
      firstSeenAt: r.firstSeenAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
      acknowledgedAt: r.acknowledgedAt?.toISOString() ?? null,
      acknowledgedByName: r.acknowledgedBy?.fullName ?? null,
    };
  }

  private areasOf(user: AuthUser): HealthArea[] {
    return HEALTH_AREAS_BY_ROLE[user.role] ?? [];
  }

  private companyOf(user: AuthUser): string {
    if (!user.companyId) throw new ForbiddenException('Korxona aniqlanmadi');
    return user.companyId;
  }
}
