import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Brackets, Repository } from 'typeorm';
import { OrderActivityType, OrderLifecycleStatus } from '../enums';
import { TenantService } from './tenant.service';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import {
  ORDER_ACTIVITY_EVENT,
  OrderActivityEvent,
} from '../events/order-activity.event';
import {
  buildPaginatedResult,
  PaginatedResult,
  resolvePagination,
} from '../dto/pagination.dto';
import { resolveDateRange } from '../utils/date-range.util';
import { DateRangePeriod } from '../dto/date-range-query.dto';

export interface LogOrderActivityInput {
  orderId: string;
  activityType: OrderActivityType;
  orderItemId?: string | null;
  shortId?: string | null;
  fromStatus?: OrderLifecycleStatus | null;
  toStatus?: OrderLifecycleStatus | null;
  performedById?: string | null;
  performedByRole?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface OrderActivityListQuery {
  page?: number;
  limit?: number;
  search?: string;
  activityType?: OrderActivityType;
  performedById?: string;
  period?: DateRangePeriod;
  dateFrom?: string;
  dateTo?: string;
}

@Injectable()
export class OrderActivityLogService {
  constructor(
    @InjectRepository(OrderActivityLog)
    private readonly logRepo: Repository<OrderActivityLog>,
    private readonly tenantService: TenantService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async log(input: LogOrderActivityInput) {
    const companyId = this.tenantService.requireCompanyId();
    const entry = this.logRepo.create({
      companyId,
      orderId: input.orderId,
      orderItemId: input.orderItemId ?? null,
      shortId: input.shortId ?? null,
      activityType: input.activityType,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      performedById: input.performedById ?? null,
      performedByRole: input.performedByRole ?? null,
      metadata: input.metadata ?? null,
    });
    const saved = await this.logRepo.save(entry);

    const event: OrderActivityEvent = {
      companyId,
      orderId: input.orderId,
      activityType: input.activityType,
      orderItemId: input.orderItemId ?? null,
      shortId: input.shortId ?? null,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      performedById: input.performedById ?? null,
      performedByRole: input.performedByRole ?? null,
      metadata: input.metadata ?? null,
    };
    this.eventEmitter.emit(ORDER_ACTIVITY_EVENT, event);

    return saved;
  }

  findByOrderId(orderId: string) {
    const companyId = this.tenantService.requireCompanyId();
    return this.logRepo.find({
      where: { orderId, companyId },
      relations: ['performedBy'],
      order: { createdAt: 'DESC' },
    });
  }

  findByItemId(orderItemId: string) {
    const companyId = this.tenantService.requireCompanyId();
    return this.logRepo.find({
      where: { orderItemId, companyId },
      relations: ['performedBy'],
      order: { createdAt: 'DESC' },
    });
  }

  /** Korxona bo‘yicha buyurtma activity jurnali (audit sahifasi). */
  async findPaginated(
    query: OrderActivityListQuery,
  ): Promise<PaginatedResult<OrderActivityLog>> {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const dateRange = resolveDateRange(query);
    const search = query.search?.trim();

    const applyFilters = (
      qb: ReturnType<Repository<OrderActivityLog>['createQueryBuilder']>,
    ) => {
      qb.where('a.companyId = :companyId', { companyId });
      if (query.activityType) {
        qb.andWhere('a.activityType = :activityType', {
          activityType: query.activityType,
        });
      }
      if (query.performedById) {
        qb.andWhere('a.performedById = :performedById', {
          performedById: query.performedById,
        });
      }
      if (dateRange) {
        qb.andWhere('a.createdAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
      if (search) {
        const pattern = `%${search}%`;
        const asNumber = Number(search.replace(/\D/g, ''));
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where('actor.fullName ILIKE :pattern', { pattern })
              .orWhere('a.shortId ILIKE :pattern', { pattern })
              .orWhere('CAST(a.orderId AS TEXT) ILIKE :pattern', { pattern });
            if (!Number.isNaN(asNumber) && asNumber > 0) {
              sub.orWhere('ord.orderNumber = :orderNumber', {
                orderNumber: asNumber,
              });
            }
          }),
        );
      }
      return qb;
    };

    const countQb = this.logRepo
      .createQueryBuilder('a')
      .leftJoin('a.order', 'ord');
    if (search) {
      countQb.leftJoin('a.performedBy', 'actor');
    }
    const total = await applyFilters(countQb).getCount();

    const data = await applyFilters(
      this.logRepo
        .createQueryBuilder('a')
        .leftJoinAndSelect('a.performedBy', 'actor')
        .leftJoinAndSelect('a.order', 'ord'),
    )
      .orderBy('a.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getMany();

    return buildPaginatedResult(data, total, page, limit);
  }
}
