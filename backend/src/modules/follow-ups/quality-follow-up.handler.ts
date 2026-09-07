import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerFollowUpStatus,
  FollowUpKind,
  OrderLifecycleStatus,
} from '../../common/enums';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import {
  OutboxConsumer,
  type OutboxHandler,
} from '../../common/outbox/outbox-consumer';
import { nextDayAtBusinessHour } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';

/**
 * Buyurtma yetkazilib bo'lganda ertasi kuni uchun sifat baholash qo'ng'irog'ini
 * yaratadi. Buyurtma moduli bundan bexabar (hodisa orqali decoupling).
 *
 * Qaysi soatga rejalashtirilishi korxona sozlamasidan (`quality_call_hour`).
 *
 * Qaysi hodisalarda uyg'onishi `outbox-consumer.ts` da
 * (`QUALITY_FOLLOW_UP_TRIGGERS`) — navbat qatori faqat o'sha hodisalarda
 * yoziladi, ya'ni ro'yxat bitta joyda turadi.
 *
 * IDEMPOTENT: navbat qayta ursa ikkinchi qo'ng'iroq yaratilmaydi — buyurtma
 * bo'yicha ham, o'sha kun bo'yicha ham mavjudlik tekshiriladi. Bu SHART:
 * navbat kamida bir marta yetkazadi, ba'zan ko'proq.
 */
@Injectable()
export class QualityFollowUpHandler implements OutboxHandler {
  readonly consumer = OutboxConsumer.QUALITY_FOLLOW_UP;

  constructor(
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly timings: CompanyTimingsService,
  ) {}

  // Xato YUTILMAYDI: navbat uni ushlaydi, yozadi va qayta uradi.
  async handle(event: OrderActivityEvent): Promise<void> {
    await this.scheduleQualityCall(event.companyId, event.orderId);
  }

  private async scheduleQualityCall(
    companyId: string,
    orderId: string,
  ): Promise<void> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company || !company.qualityCallEnabled) return;

    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) return;
    // Faqat haqiqatan yakunlangan (mijozga topshirilgan) buyurtmalar uchun.
    if (order.status !== OrderLifecycleStatus.COMPLETED) return;

    // Shu buyurtmaga sifat qo'ng'irog'i allaqachon bormi (qayta yetkazish/qaytish holatlari).
    const existingForOrder = await this.followUpRepo.findOne({
      where: { companyId, orderId, kind: FollowUpKind.QUALITY },
    });
    if (existingForOrder) return;

    const callHour = await this.timings.valueOf(
      companyId,
      COMPANY_TIMINGS.QUALITY_CALL_HOUR,
    );
    const scheduledAt = nextDayAtBusinessHour(
      order.deliveredAt ?? new Date(),
      callHour,
    );

    // Bir mijozga o'sha kunga allaqachon PENDING sifat qo'ng'irog'i bo'lsa — takrorlamaymiz
    // (split/qisman yetkazishda bir kunda bir nechta qo'ng'iroq bo'lmasligi uchun).
    // Bir biznes kunida yetkazilgan buyurtmalar bir xil scheduledAt beradi (deterministik).
    const sameDay = await this.followUpRepo.findOne({
      where: {
        companyId,
        customerId: order.customerId,
        kind: FollowUpKind.QUALITY,
        status: CustomerFollowUpStatus.PENDING,
        scheduledAt,
      },
    });
    if (sameDay) return;

    await this.followUpRepo.save(
      this.followUpRepo.create({
        companyId,
        customerId: order.customerId,
        operatorId: null,
        kind: FollowUpKind.QUALITY,
        scheduledAt,
        status: CustomerFollowUpStatus.PENDING,
        orderId,
      }),
    );
  }
}
