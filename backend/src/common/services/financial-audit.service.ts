import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository } from 'typeorm';
import {
  FinancialAuditAction,
  FinancialAuditEntityType,
} from '../enums';
import { AuthUser } from '../interfaces/auth.interface';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { TenantService } from './tenant.service';
import {
  buildPaginatedResult,
  PaginatedResult,
  resolvePagination,
} from '../dto/pagination.dto';
import { resolveDateRange } from '../utils/date-range.util';
import { DateRangePeriod } from '../dto/date-range-query.dto';

export interface FinancialAuditInput {
  entityType: FinancialAuditEntityType;
  entityId: string;
  action: FinancialAuditAction;
  actor?: AuthUser | null;
  note?: string | null;
  snapshot?: Record<string, unknown> | null;
}

/** Audit ro'yxati uchun qidiruv/filtr parametrlari. */
export interface FinancialAuditListQuery {
  page?: number;
  limit?: number;
  search?: string;
  entityType?: FinancialAuditEntityType;
  action?: FinancialAuditAction;
  actorId?: string;
  period?: DateRangePeriod;
  dateFrom?: string;
  dateTo?: string;
}

/**
 * Moliyaviy audit jurnali (append-only): kim, qachon, qaysi moliyaviy yozuvga
 * nima qildi. Defter (ledger) pul harakatini yozadi; bu esa mas'uliyat izini
 * (kim tahrirladi/o'chirdi, sabab, snapshot) beradi. O'chirilgan yozuvlar
 * tarixda qoladi.
 */
@Injectable()
export class FinancialAuditService {
  constructor(
    @InjectRepository(FinancialAuditLog)
    private readonly auditRepo: Repository<FinancialAuditLog>,
    private readonly tenantService: TenantService,
  ) {}

  /**
   * Audit yozuvini saqlaydi. `manager` berilsa — chaqiruvchining tranzaksiyasi
   * ichida (o'zgarish bilan atomar); aks holda mustaqil.
   */
  async record(
    input: FinancialAuditInput,
    manager?: EntityManager,
  ): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const repo = manager
      ? manager.getRepository(FinancialAuditLog)
      : this.auditRepo;
    await repo.save(
      repo.create({
        companyId,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        actorId: input.actor?.userId ?? null,
        actorRole: input.actor?.role ?? null,
        note: input.note ?? null,
        snapshot: input.snapshot ?? null,
      }),
    );
  }

  /** Bitta yozuv bo'yicha audit tarixi (eng yangi birinchi). */
  async findForEntity(
    entityType: FinancialAuditEntityType,
    entityId: string,
  ): Promise<FinancialAuditLog[]> {
    const companyId = this.tenantService.requireCompanyId();
    return this.auditRepo.find({
      where: { companyId, entityType, entityId },
      relations: ['actor'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Audit jurnalini qidiruv, filtrlar va sahifalash bilan qaytaradi.
   * Qidiruv: ijrochi ismi, izoh, entity id.
   */
  async findPaginated(
    query: FinancialAuditListQuery,
  ): Promise<PaginatedResult<FinancialAuditLog>> {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const dateRange = resolveDateRange(query);
    const search = query.search?.trim();

    const applyFilters = (
      qb: ReturnType<Repository<FinancialAuditLog>['createQueryBuilder']>,
    ) => {
      qb.where('a.companyId = :companyId', { companyId });

      if (query.entityType) {
        qb.andWhere('a.entityType = :entityType', {
          entityType: query.entityType,
        });
      }
      if (query.action) {
        qb.andWhere('a.action = :action', { action: query.action });
      }
      if (query.actorId) {
        qb.andWhere('a.actorId = :actorId', { actorId: query.actorId });
      }
      if (dateRange) {
        qb.andWhere('a.createdAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
      if (search) {
        const pattern = `%${search}%`;
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where('actor.fullName ILIKE :pattern', { pattern })
              .orWhere('a.note ILIKE :pattern', { pattern })
              .orWhere('CAST(a.entityId AS TEXT) ILIKE :pattern', {
                pattern,
              });
          }),
        );
      }
      return qb;
    };

    // Count: faqat filter uchun join (select yo'q) — leftJoinAndSelect getCount bilan muammo.
    const countQb = this.auditRepo.createQueryBuilder('a');
    if (search) {
      countQb.leftJoin('a.actor', 'actor');
    }
    const total = await applyFilters(countQb).getCount();

    const data = await applyFilters(
      this.auditRepo
        .createQueryBuilder('a')
        .leftJoinAndSelect('a.actor', 'actor'),
    )
      .orderBy('a.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getMany();

    return buildPaginatedResult(data, total, page, limit);
  }
}
