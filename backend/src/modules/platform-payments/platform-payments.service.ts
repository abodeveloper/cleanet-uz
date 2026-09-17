import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import { SubscriptionInvoiceStatus } from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import { PlatformPaymentsQueryDto } from './dto/platform-payments-query.dto';

/**
 * Platforma obuna to‘lovlari — qaysi korxonadan qancha pul kelgani.
 *
 * Dashboard faqat jami summani ko‘rsatadi; bu sahifa har bir to‘lov
 * qatorini ko‘rsatadi (Click, qo‘lda kiritilgan, bank…). Platformaning
 * o‘z korxonasi mijoz emas — hisobga kirmaydi.
 */
@Injectable()
export class PlatformPaymentsService {
  constructor(
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepo: Repository<SubscriptionInvoice>,
    private readonly platformTenant: PlatformTenantService,
  ) {}

  async findPaginated(query: PlatformPaymentsQueryDto) {
    const { page, limit, skip } = resolvePagination(query);

    const countQb = this.invoiceRepo
      .createQueryBuilder('i')
      .leftJoin('i.company', 'company');
    await this.applyFilters(countQb, query);
    const total = await countQb.getCount();

    const qb = this.invoiceRepo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.company', 'company')
      .leftJoinAndSelect('i.createdBy', 'createdBy');
    await this.applyFilters(qb, query);

    const rows = await qb
      .orderBy('i.paidAt', 'DESC', 'NULLS LAST')
      .addOrderBy('i.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getMany();

    return buildPaginatedResult(
      rows.map((row) => ({
        id: row.id,
        companyId: row.companyId,
        companyName: row.company?.name ?? null,
        amount: row.amount,
        status: row.status,
        method: row.method,
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
        paidAt: row.paidAt,
        note: row.note,
        createdAt: row.createdAt,
        createdByName: row.createdBy?.fullName ?? null,
        externalProvider: row.externalProvider,
        externalId: row.externalId,
      })),
      total,
      page,
      limit,
    );
  }

  /**
   * Filtrlangan to‘lovlar bo‘yicha jami.
   * Holat filtri bu yerda QO‘LLANMAYDI — kartalar «to‘langan / kutilmoqda»
   * bo‘yicha ajratiladi; aks holda «To‘langan» filtrida kutilayotgan
   * kartasi doim 0 bo‘lib qolardi.
   */
  async getSummary(query: PlatformPaymentsQueryDto) {
    const qb = this.invoiceRepo.createQueryBuilder('i').leftJoin('i.company', 'company');
    await this.applyFilters(qb, query, { ignoreStatus: true });

    const rows = await qb
      .select('i.status', 'status')
      .addSelect('COALESCE(SUM(CAST(i.amount AS DECIMAL)), 0)', 'amount')
      .addSelect('COUNT(*)::int', 'count')
      .groupBy('i.status')
      .getRawMany<{ status: SubscriptionInvoiceStatus; amount: string; count: number }>();

    const byStatus = Object.fromEntries(
      rows.map((r) => [r.status, { amount: r.amount, count: Number(r.count) }]),
    ) as Partial<
      Record<SubscriptionInvoiceStatus, { amount: string; count: number }>
    >;

    const paid = byStatus[SubscriptionInvoiceStatus.PAID] ?? {
      amount: '0',
      count: 0,
    };
    const pending = byStatus[SubscriptionInvoiceStatus.PENDING] ?? {
      amount: '0',
      count: 0,
    };
    const cancelled = byStatus[SubscriptionInvoiceStatus.CANCELLED] ?? {
      amount: '0',
      count: 0,
    };

    return {
      paidAmount: paid.amount,
      paidCount: paid.count,
      pendingAmount: pending.amount,
      pendingCount: pending.count,
      cancelledCount: cancelled.count,
    };
  }

  private async applyFilters(
    qb: SelectQueryBuilder<SubscriptionInvoice>,
    query: PlatformPaymentsQueryDto,
    opts?: { ignoreStatus?: boolean },
  ) {
    const platformIds = await this.platformTenant.getIds();
    if (platformIds.length > 0) {
      qb.andWhere('i.company_id NOT IN (:...platformIds)', { platformIds });
    }

    if (!opts?.ignoreStatus && query.status) {
      qb.andWhere('i.status = :status', { status: query.status });
    }
    if (query.method) {
      qb.andWhere('i.method = :method', { method: query.method });
    }
    if (query.companyId) {
      qb.andWhere('i.company_id = :companyId', { companyId: query.companyId });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      // To‘langanlarda to‘lov sanasi, aks holda yaratilgan sana.
      qb.andWhere(
        'COALESCE(i.paid_at, i.created_at) BETWEEN :dateFrom AND :dateTo',
        { dateFrom: dateRange.from, dateTo: dateRange.to },
      );
    }

    const search = query.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('company.name ILIKE :pattern', { pattern })
            .orWhere('i.note ILIKE :pattern', { pattern })
            .orWhere('i.external_id ILIKE :pattern', { pattern });
        }),
      );
    }

    return qb;
  }
}
