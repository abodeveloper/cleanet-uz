import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionInvoiceStatus } from '../../common/enums';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import { Company } from '../../entities/company.entity';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import { CompaniesService } from '../companies/companies.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import type { PlatformDashboardPeriod } from './dto/platform-dashboard-query.dto';
import { buildPortfolio, type WorklistReason } from './platform-portfolio';

export type { WorklistReason };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Ish navbatida ko'rsatiladigan maksimal qator. */
const WORKLIST_LIMIT = 10;

@Injectable()
export class PlatformDashboardService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepo: Repository<SubscriptionInvoice>,
    private readonly companyAccess: CompanyAccessService,
    private readonly platformTenant: PlatformTenantService,
    private readonly companies: CompaniesService,
    private readonly platformSettings: PlatformSettingsService,
  ) {}

  async getDashboard(period: PlatformDashboardPeriod = '30') {
    const days = Number(period) || 30;
    const now = new Date();
    const periodStart = new Date(now.getTime() - days * DAY_MS);
    const defaults = await this.companyAccess.getDefaults();
    const { purgeAfterDays } = await this.companyAccess.getRetention();
    const purgeThreshold = new Date(now.getTime() - purgeAfterDays * DAY_MS);

    // Platformaning o'z korxonasi mijoz emas — hech bir hisobga kirmaydi.
    const platformIds = await this.platformTenant.getIds();

    const companyQb = this.companyRepo
      .createQueryBuilder('c')
      .select([
        'c.id',
        'c.name',
        'c.phone',
        'c.subscriptionStatus',
        'c.isActive',
        'c.subscriptionExpiresAt',
        'c.isUnlimited',
        'c.suspendedAt',
        'c.graceDays',
        'c.archivedAt',
        'c.monthlyFee',
        'c.createdAt',
      ]);
    await this.platformTenant.applyCustomerScope(companyQb, 'c');

    const invoiceScope = (
      qb: ReturnType<typeof this.invoiceRepo.createQueryBuilder>,
    ) => {
      qb.where('i.status = :status', {
        status: SubscriptionInvoiceStatus.PAID,
      })
        .andWhere('i.paid_at >= :periodStart', { periodStart })
        .andWhere('i.paid_at < :now', { now });
      if (platformIds.length > 0) {
        qb.andWhere('i.company_id NOT IN (:...platformIds)', { platformIds });
      }
      return qb;
    };

    const [customers, paidRow, paymentsTrend, settings] = await Promise.all([
      companyQb.orderBy('c.createdAt', 'DESC').getMany(),
      invoiceScope(this.invoiceRepo.createQueryBuilder('i'))
        .select('COALESCE(SUM(CAST(i.amount AS DECIMAL)), 0)', 'amount')
        .addSelect('COUNT(*)::int', 'count')
        .getRawOne<{ amount: string; count: number }>(),
      invoiceScope(this.invoiceRepo.createQueryBuilder('i'))
        .select("to_char(i.paid_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')", 'day')
        .addSelect('COALESCE(SUM(CAST(i.amount AS DECIMAL)), 0)', 'amount')
        .groupBy('day')
        .orderBy('day', 'ASC')
        .getRawMany<{ day: string; amount: string }>(),
      this.platformSettings.getPublicView(),
    ]);

    // Rahbar xaritasi bir marta olinadi: u ham ko'rsatkich (rahbarsiz
    // korxona), ham ro'yxatdagi kontakt uchun kerak.
    const admins = await this.companies.findPrimaryAdmins(
      customers.map((c) => c.id),
    );

    const portfolio = buildPortfolio(customers, {
      defaults,
      now,
      purgeThreshold,
      hasAdmin: (id) => admins.has(id),
    });

    const createdByDay = new Map<string, number>();
    for (const company of customers) {
      if (company.createdAt < periodStart || company.createdAt >= now) continue;
      const day = company.createdAt.toISOString().slice(0, 10);
      createdByDay.set(day, (createdByDay.get(day) ?? 0) + 1);
    }
    const paidByDay = new Map(
      paymentsTrend.map((r) => [r.day, Number(r.amount) || 0]),
    );
    const dayKeys = this.enumerateDays(periodStart, now);

    const { counts } = portfolio;

    return {
      periodDays: days,
      attention: {
        expiringSoon: counts.expiringSoon,
        grace: counts.grace,
        expired: counts.expired,
        suspended: counts.suspended,
        cancelled: counts.cancelled,
        archived: counts.archived,
        purgeReady: counts.purgeReady,
        noAdmin: counts.noAdmin,
      },
      portfolio: {
        total: counts.total,
        active: counts.active,
        trial: counts.trial,
        unlimited: counts.unlimited,
        mrr: portfolio.mrr,
        mrrAtRisk: portfolio.mrrAtRisk,
        paidThisPeriod: Number(paidRow?.amount ?? 0),
        invoiceCountThisPeriod: Number(paidRow?.count ?? 0),
        newThisPeriod: [...createdByDay.values()].reduce((a, b) => a + b, 0),
      },
      trends: {
        companiesCreated: dayKeys.map((day) => ({
          date: day,
          count: createdByDay.get(day) ?? 0,
        })),
        paymentsReceived: dayKeys.map((day) => ({
          date: day,
          amount: paidByDay.get(day) ?? 0,
        })),
      },
      distribution: portfolio.distribution,
      worklist: portfolio.worklist.slice(0, WORKLIST_LIMIT).map((item) => ({
        companyId: item.companyId,
        name: item.name,
        state: item.state,
        reason: item.reason,
        expiresAt: item.expiresAt?.toISOString() ?? null,
        monthlyFee: item.monthlyFee,
        primaryAdmin: admins.get(item.companyId) ?? null,
      })),
      recentCompanies: customers.slice(0, 5).map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        state: portfolio.states.get(c.id) ?? null,
        subscriptionStatus: c.subscriptionStatus,
        createdAt: c.createdAt.toISOString(),
        primaryAdmin: admins.get(c.id) ?? null,
      })),
      health: {
        telegramBotConfigured: settings.telegramBotTokenConfigured,
        aiConfigured:
          settings.llmProvider === 'anthropic'
            ? settings.anthropicApiKeyConfigured
            : settings.geminiApiKeyConfigured,
        warnDays: settings.subscriptionWarnDays,
        graceDays: settings.subscriptionGraceDays,
        purgeAfterDays: settings.purgeAfterDays,
      },
    };
  }

  /** Period ichidagi har bir UTC kunni YYYY-MM-DD qilib beradi. */
  private enumerateDays(from: Date, to: Date): string[] {
    const days: string[] = [];
    const cursor = new Date(
      Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
    );
    const end = new Date(
      Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()),
    );
    while (cursor < end) {
      days.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return days;
  }
}
