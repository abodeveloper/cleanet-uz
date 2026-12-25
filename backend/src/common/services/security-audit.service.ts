import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, MoreThan, Repository } from 'typeorm';
import { SecurityAuditEvent } from '../enums';
import { SecurityAuditLog } from '../../entities/security-audit-log.entity';
import { TenantService } from './tenant.service';
import {
  buildPaginatedResult,
  PaginatedResult,
  resolvePagination,
} from '../dto/pagination.dto';
import { resolveDateRange } from '../utils/date-range.util';
import { DateRangePeriod } from '../dto/date-range-query.dto';
import type { ClientRequestMeta } from '../utils/request-meta.util';
import { deviceFingerprint } from '../utils/device-fingerprint.util';

const AUTH_EVENTS: SecurityAuditEvent[] = [
  SecurityAuditEvent.LOGIN_SUCCESS,
  SecurityAuditEvent.LOGIN_FAILURE,
  SecurityAuditEvent.PASSWORD_CHANGE,
  SecurityAuditEvent.PASSWORD_RESET_REQUEST,
  SecurityAuditEvent.PASSWORD_RESET_SUCCESS,
  SecurityAuditEvent.PASSWORD_RESET_FAILURE,
];

const USER_EVENTS: SecurityAuditEvent[] = [
  SecurityAuditEvent.USER_CREATED,
  SecurityAuditEvent.USER_UPDATED,
  SecurityAuditEvent.USER_DELETED,
  SecurityAuditEvent.USER_PASSWORD_RESET,
  SecurityAuditEvent.PASSWORD_CHANGE,
  SecurityAuditEvent.PASSWORD_RESET_REQUEST,
  SecurityAuditEvent.PASSWORD_RESET_SUCCESS,
  SecurityAuditEvent.PASSWORD_RESET_FAILURE,
];

export interface SecurityAuditInput {
  event: SecurityAuditEvent;
  success?: boolean;
  companyId?: string | null;
  actorId?: string | null;
  actorRole?: string | null;
  phoneAttempt?: string | null;
  targetUserId?: string | null;
  meta?: ClientRequestMeta | null;
  metadata?: Record<string, unknown> | null;
}

/** Xavfsizlik auditi ro‘yxati filtrlari. */
export interface SecurityAuditListQuery {
  page?: number;
  limit?: number;
  search?: string;
  event?: SecurityAuditEvent;
  category?: 'all' | 'auth' | 'users';
  actorId?: string;
  success?: boolean;
  period?: DateRangePeriod;
  dateFrom?: string;
  dateTo?: string;
}

/**
 * Xavfsizlik auditi (append-only). Yozish tenant kontekstiga bog‘liq emas
 * (login public); o‘qish — joriy company_id bo‘yicha.
 * Yozuv xatosi asosiy biznes oqimini buzmasligi kerak.
 */
@Injectable()
export class SecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(
    @InjectRepository(SecurityAuditLog)
    private readonly auditRepo: Repository<SecurityAuditLog>,
    private readonly tenantService: TenantService,
  ) {}

  async record(input: SecurityAuditInput): Promise<void> {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          companyId: input.companyId ?? null,
          event: input.event,
          success: input.success ?? true,
          actorId: input.actorId ?? null,
          actorRole: input.actorRole ?? null,
          phoneAttempt: input.phoneAttempt ?? null,
          targetUserId: input.targetUserId ?? null,
          ipAddress: input.meta?.ipAddress ?? null,
          userAgent: input.meta?.userAgent ?? null,
          metadata: input.metadata ?? null,
        }),
      );
    } catch (err) {
      this.logger.error(
        `Security audit yozilmadi (${input.event})`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /**
   * Oldingi muvaffaqiyatli loginlarda shu brauzer+OS bo‘lganmi.
   * Yo‘q bo‘lsa — yangi qurilma.
   */
  async isNewDeviceLogin(
    actorId: string,
    userAgent: string | null | undefined,
  ): Promise<boolean> {
    const fingerprint = deviceFingerprint(userAgent);
    const previous = await this.auditRepo.find({
      where: {
        actorId,
        event: SecurityAuditEvent.LOGIN_SUCCESS,
        success: true,
      },
      select: ['id', 'userAgent'],
      order: { createdAt: 'DESC' },
      take: 50,
    });

    if (previous.length === 0) return true;

    return !previous.some(
      (row) => deviceFingerprint(row.userAgent) === fingerprint,
    );
  }

  /** Shu odam shu manzildan oxirgi 30 kunda muvaffaqiyatli kirganmi. */
  async hasRecentLoginFrom(
    actorId: string,
    ipAddress: string | null | undefined,
  ): Promise<boolean> {
    if (!ipAddress) return false;
    return this.auditRepo.exists({
      where: {
        actorId,
        event: SecurityAuditEvent.LOGIN_SUCCESS,
        ipAddress,
        createdAt: MoreThan(new Date(Date.now() - 30 * 86_400_000)),
      },
    });
  }

  async findPaginated(
    query: SecurityAuditListQuery,
  ): Promise<PaginatedResult<SecurityAuditLog>> {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const dateRange = resolveDateRange(query);
    const search = query.search?.trim();

    const applyFilters = (
      qb: ReturnType<Repository<SecurityAuditLog>['createQueryBuilder']>,
    ) => {
      qb.where('a.companyId = :companyId', { companyId });

      if (query.event) {
        qb.andWhere('a.event = :event', { event: query.event });
      } else if (query.category === 'auth') {
        qb.andWhere('a.event IN (:...events)', { events: AUTH_EVENTS });
      } else if (query.category === 'users') {
        qb.andWhere('a.event IN (:...events)', { events: USER_EVENTS });
      }
      if (query.actorId) {
        qb.andWhere('a.actorId = :actorId', { actorId: query.actorId });
      }
      if (query.success === true || query.success === false) {
        qb.andWhere('a.success = :success', { success: query.success });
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
              .orWhere('target.fullName ILIKE :pattern', { pattern })
              .orWhere('a.phoneAttempt ILIKE :pattern', { pattern })
              .orWhere('a.ipAddress ILIKE :pattern', { pattern });
          }),
        );
      }
      return qb;
    };

    const countQb = this.auditRepo.createQueryBuilder('a');
    if (search) {
      countQb.leftJoin('a.actor', 'actor').leftJoin('a.targetUser', 'target');
    }
    const total = await applyFilters(countQb).getCount();

    const data = await applyFilters(
      this.auditRepo
        .createQueryBuilder('a')
        .leftJoinAndSelect('a.actor', 'actor')
        .leftJoinAndSelect('a.targetUser', 'target'),
    )
      .orderBy('a.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getMany();

    return buildPaginatedResult(data, total, page, limit);
  }
}
