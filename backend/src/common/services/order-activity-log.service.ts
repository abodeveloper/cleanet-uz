import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Brackets, EntityManager, Repository } from 'typeorm';
import { OrderActivityType, OrderLifecycleStatus, OutboxStatus } from '../enums';
import { TenantContext } from '../context/tenant.context';
import { TenantService } from './tenant.service';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { consumersFor } from '../outbox/outbox-consumer';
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
    @InjectRepository(EventOutbox)
    private readonly outboxRepo: Repository<EventOutbox>,
    private readonly tenantService: TenantService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Buyurtma faoliyatini yozadi.
   *
   * `manager` berilsa — yozuv biznes tranzaksiyasining ichida bo'ladi. Aks
   * holda tranzaksiya orqaga qaytsa jurnalda soxta yozuv qolib ketardi.
   */
  async log(input: LogOrderActivityInput, manager?: EntityManager) {
    const companyId = this.tenantService.requireCompanyId();
    const repo = manager
      ? manager.getRepository(OrderActivityLog)
      : this.logRepo;
    const entry = repo.create({
      companyId,
      orderId: input.orderId,
      orderItemId: input.orderItemId ?? null,
      shortId: input.shortId ?? null,
      activityType: input.activityType,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      performedById: input.performedById ?? null,
      performedByRole: input.performedByRole ?? null,
      // So'rov kontekstidan — har bir chaqiruv joyiga qo'lda uzatilmaydi.
      ipAddress: TenantContext.getIpAddress(),
      userAgent: TenantContext.getUserAgent(),
      metadata: input.metadata ?? null,
    });
    const saved = await repo.save(entry);

    // Yetkazish navbatiga qator(lar) — jurnal yozuvi BILAN BIR TRANZAKSIYADA.
    // Shu sababli «hodisa yozildi, lekin ish navbatga tushmadi» degan holat
    // bo'lishi MUMKIN EMAS: ikkalasi birga commit bo'ladi yoki ikkalasi ham
    // bo'lmaydi (transactional outbox).
    //
    // Har iste'molchiga ALOHIDA qator: bittasi yiqilsa boshqasi ta'sirlanmaydi
    // va faqat yiqilgani qayta uriniladi. Qaysi hodisa kimni qiziqtirishi
    // `outbox-consumer.ts` da — handler'lar bilan bitta manbadan.
    const consumers = consumersFor(input.activityType);
    if (consumers.length) {
      const outboxRepo = manager
        ? manager.getRepository(EventOutbox)
        : this.outboxRepo;
      await outboxRepo.save(
        consumers.map((consumer) =>
          outboxRepo.create({
            companyId,
            activityLogId: saved.id,
            consumer,
            status: OutboxStatus.PENDING,
            attempts: 0,
            nextAttemptAt: new Date(),
          }),
        ),
      );
    }

    const event: OrderActivityEvent = {
      activityLogId: saved.id,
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
    this.scheduleActivityEvent(event, manager);

    return saved;
  }

  /**
   * Tranzaksiya ichidagi hodisalar commitdan OLDIN emit qilinsa, listener
   * buyurtma qatorini o'qiy olmaydi (qulf) yoki commit bo'lmagan o'zgarishni
   * ko'radi. Shuning uchun faol tranzaksiyada emit commit/rollback dan keyin.
   */
  private scheduleActivityEvent(
    event: OrderActivityEvent,
    manager?: EntityManager,
  ): void {
    const qr = manager?.queryRunner;
    if (!qr?.isTransactionActive) {
      this.eventEmitter.emit(ORDER_ACTIVITY_EVENT, event);
      return;
    }

    type ActivityBag = {
      pendingOrderActivityEvents?: OrderActivityEvent[];
      orderActivityHooked?: boolean;
    };
    const bag = (qr.data ??= {}) as ActivityBag;
    (bag.pendingOrderActivityEvents ??= []).push(event);

    if (bag.orderActivityHooked) return;
    bag.orderActivityHooked = true;

    const flush = () => {
      const pending = bag.pendingOrderActivityEvents ?? [];
      bag.pendingOrderActivityEvents = [];
      for (const e of pending) {
        this.eventEmitter.emit(ORDER_ACTIVITY_EVENT, e);
      }
    };

    const origCommit = qr.commitTransaction.bind(qr);
    qr.commitTransaction = async () => {
      await origCommit();
      flush();
    };

    const origRollback = qr.rollbackTransaction.bind(qr);
    qr.rollbackTransaction = async () => {
      await origRollback();
      bag.pendingOrderActivityEvents = [];
    };
  }

  /**
   * Buyurtma tafsilotidagi tarix.
   * IP/qurilma OLIB TASHLANADI — bu sahifa barcha rollarga ochiq, texnik iz
   * esa faqat rahbarga («Nazorat jurnali → Buyurtmalar») ko'rinishi kerak.
   */
  async findByOrderId(orderId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.logRepo.find({
      where: { orderId, companyId },
      relations: ['performedBy'],
      order: { createdAt: 'DESC' },
    });
    return rows.map(({ ipAddress: _ip, userAgent: _ua, ...rest }) => rest);
  }

  async findByItemId(orderItemId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.logRepo.find({
      where: { orderItemId, companyId },
      relations: ['performedBy'],
      order: { createdAt: 'DESC' },
    });
    return rows.map(({ ipAddress: _ip, userAgent: _ua, ...rest }) => rest);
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
