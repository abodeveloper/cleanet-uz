import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CustomerFollowUpStatus, FollowUpKind } from '../../common/enums';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import {
  OutboxConsumer,
  type OutboxHandler,
} from '../../common/outbox/outbox-consumer';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { OrderRequestsService } from '../order-requests/order-requests.service';
import { OrdersService } from '../orders/orders.service';

/**
 * Buyurtma ochilganda mijozning ochiq sotuv qo'ng'irog'ini avtomatik
 * "converted" qiladi — followUpId yuborilmasa ham konversiya hisoblanadi.
 * Shu hodisada botdan kelgan buyurtma so'rovi ham yopiladi
 * (`OrderRequestsService.convertForOrder`).
 *
 * Qaysi hodisada uyg'onishi `outbox-consumer.ts` da
 * (`SALES_FOLLOW_UP_TRIGGERS`).
 *
 * IDEMPOTENT: allaqachon bog'langan buyurtma qayta yozilmaydi — navbat
 * kamida bir marta yetkazadi, ba'zan ko'proq.
 */
@Injectable()
export class SalesFollowUpConversionHandler implements OutboxHandler {
  readonly consumer = OutboxConsumer.SALES_FOLLOW_UP;

  constructor(
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly orderRequests: OrderRequestsService,
    private readonly orders: OrdersService,
  ) {}

  // Xato YUTILMAYDI: navbat uni ushlaydi, yozadi va qayta uradi.
  async handle(event: OrderActivityEvent): Promise<void> {
    await this.convertPendingSalesCall(event.companyId, event.orderId);
  }

  private async convertPendingSalesCall(
    companyId: string,
    orderId: string,
  ): Promise<void> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      select: {
        id: true,
        companyId: true,
        customerId: true,
        orderNumber: true,
        fulfillmentMode: true,
        operatorId: true,
        customer: {
          id: true,
          telegramChatId: true,
          phoneNumber: true,
          phoneNumber2: true,
        },
      },
      relations: { customer: true },
    });
    if (!order?.customerId) return;

    // Botdan buyurtma so'rovi («Murojaatlar») — o'zi idempotent va
    // sotuv qo'ng'irog'idan MUSTAQIL: mijozda ikkalasi ham bo'lishi mumkin.
    await this.orderRequests.convertForOrder(order);
    // Murojaatdagi promokod / kanal bonusi — bog'langan zahoti, mijozga
    // «buyurtma ochildi» ketishidan OLDIN (xabarda chegirma ko'rinsin).
    await this.orders.applyRequestPromotions(order);
    // Mijozga «buyurtma ochildi» — so'rovsiz ochilganda ham (bir marta).
    await this.orderRequests.notifyOrderOpened(order);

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
