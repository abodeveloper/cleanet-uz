import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerFollowUpStatus,
  FollowUpKind,
  OrderActivityType,
} from '../../common/enums';
import { ORDER_ACTIVITY_EVENT } from '../../common/events/order-activity.event';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';

/**
 * Buyurtma ochilganda mijozning ochiq sotuv qo'ng'irog'ini avtomatik
 * "converted" qiladi — followUpId yuborilmasa ham konversiya hisoblanadi.
 */
@Injectable()
export class SalesFollowUpConversionListener {
  private readonly logger = new Logger(SalesFollowUpConversionListener.name);

  constructor(
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
  ) {}

  @OnEvent(ORDER_ACTIVITY_EVENT, { async: true })
  async handle(event: OrderActivityEvent): Promise<void> {
    if (event.activityType !== OrderActivityType.ORDER_CREATED) return;
    try {
      await this.convertPendingSalesCall(event.companyId, event.orderId);
    } catch (err) {
      this.logger.warn(
        `Sotuv konversiyasini yozib bo'lmadi (order=${event.orderId}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async convertPendingSalesCall(
    companyId: string,
    orderId: string,
  ): Promise<void> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      select: ['id', 'customerId'],
    });
    if (!order?.customerId) return;

    // Allaqachon bog'langan bo'lsa — qayta yozmaymiz.
    const alreadyLinked = await this.followUpRepo.findOne({
      where: {
        companyId,
        orderId,
        kind: FollowUpKind.SALES,
      },
      select: ['id'],
    });
    if (alreadyLinked) return;

    const pending = await this.followUpRepo.findOne({
      where: {
        companyId,
        customerId: order.customerId,
        kind: FollowUpKind.SALES,
        status: CustomerFollowUpStatus.PENDING,
      },
      order: { scheduledAt: 'ASC' },
    });
    if (!pending) return;

    pending.status = CustomerFollowUpStatus.CONVERTED;
    pending.completedAt = new Date();
    pending.orderId = orderId;
    pending.outcomeNote = pending.outcomeNote ?? 'Buyurtma ochildi';
    await this.followUpRepo.save(pending);
  }
}
