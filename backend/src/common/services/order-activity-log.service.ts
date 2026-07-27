import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { OrderActivityType, OrderLifecycleStatus } from '../enums';
import { TenantService } from './tenant.service';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import {
  ORDER_ACTIVITY_EVENT,
  OrderActivityEvent,
} from '../events/order-activity.event';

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

    // Bildirishnoma moduli uchun domain hodisa tarqatamiz. Xatolik biznes oqimini to'xtatmasligi kerak.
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

  /** Bitta buyumga oid amallar tarixi (buyum sahifasi uchun). */
  findByItemId(orderItemId: string) {
    const companyId = this.tenantService.requireCompanyId();
    return this.logRepo.find({
      where: { orderItemId, companyId },
      relations: ['performedBy'],
      order: { createdAt: 'DESC' },
    });
  }
}
