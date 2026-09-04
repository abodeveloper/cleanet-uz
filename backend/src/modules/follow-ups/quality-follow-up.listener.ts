import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerFollowUpStatus,
  FollowUpKind,
  OrderActivityType,
  OrderLifecycleStatus,
} from '../../common/enums';
import { ORDER_ACTIVITY_EVENT } from '../../common/events/order-activity.event';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import { nextDayAtBusinessHour } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';

// Qaysi soatga rejalashtirilishi korxona sozlamasidan (`quality_call_hour`).

// Buyurtma "yetkazib bo'lindi / yopildi" holatiga o'tishini bildiruvchi hodisalar.
// Ikkalasi ham buyurtma mijozga topshirilganini anglatadi — qaysi oqim ishlatilishiga
// qarab biri chiqadi (haydovchi to'lovsiz yetkazsa DELIVERY_COMPLETED; to'lov bilan
// yopilsa ORDER_CLOSED). Dublikat himoyasi bir buyurtmaga bitta qo'ng'iroq bo'lishini kafolatlaydi.
const DELIVERY_TRIGGERS = new Set<OrderActivityType>([
  OrderActivityType.DELIVERY_COMPLETED,
  OrderActivityType.ORDER_CLOSED,
]);

// Buyurtma yetkazilib bo'lganda ertasi kuni uchun sifat baholash qo'ng'irog'ini
// avtomatik yaratadi. Buyurtma moduli bundan bexabar (event orqali decoupling).
// Xatolik asosiy biznes oqimini to'xtatmasligi uchun hammasi try/catch ichida.
@Injectable()
export class QualityFollowUpListener {
  private readonly logger = new Logger(QualityFollowUpListener.name);

  constructor(
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly timings: CompanyTimingsService,
  ) {}

  @OnEvent(ORDER_ACTIVITY_EVENT, { async: true })
  async handle(event: OrderActivityEvent): Promise<void> {
    if (!DELIVERY_TRIGGERS.has(event.activityType)) return;
    try {
      await this.scheduleQualityCall(event.companyId, event.orderId);
    } catch (err) {
      this.logger.error(
        `Sifat qo'ng'irog'ini yaratishda xatolik (order ${event.orderId}): ${String(err)}`,
      );
    }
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
