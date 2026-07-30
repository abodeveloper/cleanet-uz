import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { SecurityAuditLog } from '../../entities/security-audit-log.entity';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';

const DEFAULT_RETENTION_DAYS = 365;
const MIN_RETENTION_DAYS = 30;

/** Har korxona sozlamasi bo‘yicha eski audit yozuvlarini tozalaydi. */
@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);

  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(SecurityAuditLog)
    private readonly securityRepo: Repository<SecurityAuditLog>,
    @InjectRepository(FinancialAuditLog)
    private readonly financialRepo: Repository<FinancialAuditLog>,
    @InjectRepository(DomainAuditLog)
    private readonly domainRepo: Repository<DomainAuditLog>,
    @InjectRepository(OrderActivityLog)
    private readonly orderActivityRepo: Repository<OrderActivityLog>,
  ) {}

  private normalizeDays(raw: number | null | undefined): number {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < MIN_RETENTION_DAYS) {
      return DEFAULT_RETENTION_DAYS;
    }
    return Math.floor(n);
  }

  /** company_id = null login fail’lar uchun platforma default (env yoki 365). */
  private orphanRetentionDays(): number {
    const raw = process.env.AUDIT_RETENTION_DAYS;
    return this.normalizeDays(raw ? Number(raw) : DEFAULT_RETENTION_DAYS);
  }

  private cutoffForDays(days: number): Date {
    return new Date(Date.now() - days * 24 * 60 * 60_000);
  }

  private async purgeCompany(
    companyId: string,
    days: number,
  ): Promise<{
    security: number;
    financial: number;
    domain: number;
    orders: number;
  }> {
    const cutoff = this.cutoffForDays(days);
    const [security, financial, domain, orders] = await Promise.all([
      this.securityRepo.delete({
        companyId,
        createdAt: LessThan(cutoff),
      }),
      this.financialRepo.delete({
        companyId,
        createdAt: LessThan(cutoff),
      }),
      this.domainRepo.delete({
        companyId,
        createdAt: LessThan(cutoff),
      }),
      this.orderActivityRepo.delete({
        companyId,
        createdAt: LessThan(cutoff),
      }),
    ]);
    return {
      security: security.affected ?? 0,
      financial: financial.affected ?? 0,
      domain: domain.affected ?? 0,
      orders: orders.affected ?? 0,
    };
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeOldLogs(): Promise<void> {
    const companies = await this.companyRepo.find({
      select: ['id', 'auditRetentionDays'],
    });

    let totalSecurity = 0;
    let totalFinancial = 0;
    let totalDomain = 0;
    let totalOrders = 0;

    for (const company of companies) {
      const days = this.normalizeDays(company.auditRetentionDays);
      const result = await this.purgeCompany(company.id, days);
      totalSecurity += result.security;
      totalFinancial += result.financial;
      totalDomain += result.domain;
      totalOrders += result.orders;
    }

    const orphanDays = this.orphanRetentionDays();
    const orphanCutoff = this.cutoffForDays(orphanDays);
    const orphanSecurity = await this.securityRepo.delete({
      companyId: IsNull(),
      createdAt: LessThan(orphanCutoff),
    });
    totalSecurity += orphanSecurity.affected ?? 0;

    this.logger.log(
      `Audit retention: companies=${companies.length}, ` +
        `orphanDays=${orphanDays}, ` +
        `security=${totalSecurity}, financial=${totalFinancial}, ` +
        `domain=${totalDomain}, orders=${totalOrders}`,
    );
  }
}
