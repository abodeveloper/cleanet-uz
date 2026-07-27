import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ORDER_ACTIVITY_EVENT } from '../../common/events/order-activity.event';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';
import { NotificationsService } from './notifications.service';

// Buyurtma faoliyati hodisalarini tinglaydi va bildirishnomalarga aylantiradi.
// Xatolik asosiy biznes oqimini to'xtatmasligi uchun hammasi try/catch ichida.
@Injectable()
export class NotificationEventsListener {
  private readonly logger = new Logger(NotificationEventsListener.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly router: NotificationRouterService,
    private readonly notifications: NotificationsService,
  ) {}

  @OnEvent(ORDER_ACTIVITY_EVENT, { async: true })
  async handleOrderActivity(event: OrderActivityEvent): Promise<void> {
    try {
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
      );
    } catch (err) {
      this.logger.error(
        `Bildirishnoma yaratishda xatolik (${event.activityType}): ${String(err)}`,
      );
    }
  }
}
