import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository } from 'typeorm';
import { DomainAuditAction, DomainAuditEntityType, UserRole } from '../enums';
import { AuthUser } from '../interfaces/auth.interface';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { TenantService } from './tenant.service';
import { TenantContext } from '../context/tenant.context';
import {
  buildPaginatedResult,
  PaginatedResult,
  resolvePagination,
} from '../dto/pagination.dto';
import { resolveDateRange } from '../utils/date-range.util';
import { DateRangePeriod } from '../dto/date-range-query.dto';
import { maskAuditSnapshot } from '../utils/domain-audit-snapshot.util';

export const DOMAIN_SETTINGS_TYPES: DomainAuditEntityType[] = [
  DomainAuditEntityType.COMPANY,
  DomainAuditEntityType.SERVICE,
  DomainAuditEntityType.PAYROLL_SETTINGS,
  DomainAuditEntityType.COMPENSATION_PLAN,
  DomainAuditEntityType.COMPANY_RULES,
];

export interface DomainAuditInput {
  entityType: DomainAuditEntityType;
  entityId: string;
  action: DomainAuditAction;
  actor?: AuthUser | null;
  note?: string | null;
  snapshot?: Record<string, unknown> | null;
  /**
   * Yozuv qaysi korxonaga tegishli. Odatda tenant kontekstidan olinadi, lekin
   * super admin amallarida (obuna uzaytirish) kontekst bo'sh bo'ladi —
   * shunda maqsad korxona aniq uzatiladi.
   */
  companyId?: string;
}

export interface DomainAuditListQuery {
  page?: number;
  limit?: number;
  search?: string;
  entityType?: DomainAuditEntityType;
  /** settings | customers — entityType berilmasa guruh filtri */
  category?: 'settings' | 'customers' | 'all';
  action?: DomainAuditAction;
  actorId?: string;
  period?: DateRangePeriod;
  dateFrom?: string;
  dateTo?: string;
}

@Injectable()
export class DomainAuditService {
  private readonly logger = new Logger(DomainAuditService.name);

  constructor(
    @InjectRepository(DomainAuditLog)
    private readonly auditRepo: Repository<DomainAuditLog>,
    private readonly tenantService: TenantService,
  ) {}

  private resolveActor(actor?: AuthUser | null): AuthUser | null {
    if (actor?.userId) return actor;
    const userId = TenantContext.getUserId();
    const role = TenantContext.getRole();
    if (!userId || !role) return null;
    return {
      userId,
      sub: userId,
      role: role as UserRole,
      companyId: TenantContext.getCompanyId(),
      fullName: '',
    };
  }

  async record(
    input: DomainAuditInput,
    manager?: EntityManager,
  ): Promise<void> {
    try {
      const companyId = input.companyId ?? this.tenantService.requireCompanyId();
      const actor = this.resolveActor(input.actor);
      const repo = manager
        ? manager.getRepository(DomainAuditLog)
        : this.auditRepo;

      const snapshot = input.snapshot
        ? this.sanitizeSnapshot(input.snapshot)
        : null;

      await repo.save(
        repo.create({
          companyId,
          entityType: input.entityType,
          entityId: input.entityId,
          action: input.action,
          actorId: actor?.userId ?? null,
          actorRole: actor?.role ?? null,
          note: input.note ?? null,
          snapshot,
        }),
      );
    } catch (err) {
      this.logger.warn(
        `Domain audit yozilmadi: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  private sanitizeSnapshot(
    snapshot: Record<string, unknown>,
  ): Record<string, unknown> {
    const before = snapshot.before;
    const after = snapshot.after;
    if (
      before &&
      typeof before === 'object' &&
      after &&
      typeof after === 'object'
    ) {
      return {
        ...snapshot,
        before: maskAuditSnapshot(before as Record<string, unknown>),
        after: maskAuditSnapshot(after as Record<string, unknown>),
      };
    }
    return maskAuditSnapshot(snapshot) ?? snapshot;
  }

  /** Bitta entity + note bo‘yicha chronologiya (masalan, qarz muddati). */
  async findByEntityNote(
    entityType: DomainAuditEntityType,
    entityId: string,
    note: string,
    limit = 50,
  ): Promise<DomainAuditLog[]> {
    const companyId = this.tenantService.requireCompanyId();
    return this.auditRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.actor', 'actor')
      .where('a.companyId = :companyId', { companyId })
      .andWhere('a.entityType = :entityType', { entityType })
      .andWhere('a.entityId = :entityId', { entityId })
      .andWhere('a.note = :note', { note })
      .orderBy('a.createdAt', 'DESC')
      .take(Math.min(Math.max(limit, 1), 100))
      .getMany();
  }

  async findPaginated(
    query: DomainAuditListQuery,
  ): Promise<PaginatedResult<DomainAuditLog>> {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const dateRange = resolveDateRange(query);
    const search = query.search?.trim();

    const applyFilters = (
      qb: ReturnType<Repository<DomainAuditLog>['createQueryBuilder']>,
    ) => {
      qb.where('a.companyId = :companyId', { companyId });

      if (query.entityType) {
        qb.andWhere('a.entityType = :entityType', {
          entityType: query.entityType,
        });
      } else if (query.category === 'settings') {
        qb.andWhere('a.entityType IN (:...types)', {
          types: DOMAIN_SETTINGS_TYPES,
        });
      } else if (query.category === 'customers') {
        qb.andWhere('a.entityType = :entityType', {
          entityType: DomainAuditEntityType.CUSTOMER,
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
              .orWhere('CAST(a.entityId AS TEXT) ILIKE :pattern', { pattern });
          }),
        );
      }
      return qb;
    };

    const countQb = this.auditRepo.createQueryBuilder('a');
    if (search) {
      countQb.leftJoin('a.actor', 'actor');
    }
    const total = await applyFilters(countQb).getCount();

    /*
     * Ijrochi SUPER ADMIN bo'lishi mumkin — u platforma korxonasiga
     * biriktirilgan. `leftJoinAndSelect` uni User obyekti sifatida
     * yuklaydi, `TenantSubscriber` esa «boshqa korxona satri» deb
     * so'rovni 403 bilan to'xtatardi: korxona rahbari o'z sozlamalar
     * jurnalini umuman ocholmasdi. Shuning uchun ijrochidan faqat ismni
     * XOM ustun sifatida olamiz — tenant himoyasi joyida qoladi.
     */
    const result = await applyFilters(
      this.auditRepo
        .createQueryBuilder('a')
        .leftJoin('a.actor', 'actor')
        .addSelect('actor.fullName', 'actorFullName'),
    )
      .orderBy('a.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getRawAndEntities();

    const data = result.entities.map((row, index) => {
      const actorFullName = (
        result.raw[index] as { actorFullName?: string | null } | undefined
      )?.actorFullName;
      return Object.assign(row, {
        actorName: actorFullName ?? null,
      }) as DomainAuditLog & { actorName: string | null };
    });

    return buildPaginatedResult(data, total, page, limit);
  }

  /**
   * Super admin korxona kartochkasi — tenant kontekstisiz, berilgan companyId bo‘yicha.
   * Faqat sozlamalar guruhidagi oxirgi yozuvlar (support uchun).
   */
  async findRecentForCompany(
    companyId: string,
    limit = 10,
  ): Promise<DomainAuditLog[]> {
    const take = Math.min(Math.max(limit, 1), 50);
    return this.auditRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.actor', 'actor')
      .where('a.companyId = :companyId', { companyId })
      .andWhere('a.entityType IN (:...types)', {
        types: DOMAIN_SETTINGS_TYPES,
      })
      .orderBy('a.createdAt', 'DESC')
      .take(take)
      .getMany();
  }
}
