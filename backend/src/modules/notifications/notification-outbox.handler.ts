import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import {
  OutboxConsumer,
  type OutboxHandler,
} from '../../common/outbox/outbox-consumer';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';
import { NotificationsService } from './notifications.service';

/**
 * Hodisani xodimlarga bildirishnomaga aylantiradi.
 *
 * IDEMPOTENT: navbat qayta ursa takror xabar chiqmaydi — ichki xabar
 * `notifications.source_activity_id` bo'yicha qisman unikal indeks bilan
 * himoyalangan (`deliver` ga uzatiladi).
 */
@Injectable()
export class NotificationOutboxHandler implements OutboxHandler {
  readonly consumer = OutboxConsumer.NOTIFICATIONS;

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly router: NotificationRouterService,
    private readonly notifications: NotificationsService,
  ) {}

  async handle(event: OrderActivityEvent): Promise<void> {
    const order = await this.orderRepo.findOne({
      where: { id: event.orderId, companyId: event.companyId },
      relations: ['items', 'customer'],
    });
    if (!order) return;

    const { inApp, outbound } = await this.router.resolve(event, order);
    if (inApp.length === 0 && outbound.length === 0) return;

    await this.notifications.deliver(
      event.companyId,
      inApp,
      outbound,
      event.performedById,
      event.activityLogId ?? null,
    );
  }
}
