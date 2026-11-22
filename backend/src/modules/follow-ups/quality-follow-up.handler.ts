import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import {
  CustomerFollowUpStatus,
  CustomerSatisfaction,
  FollowUpKind,
  OrderActivityType,
  OrderLifecycleStatus,
} from '../../common/enums';
import { LOW_RATING_MAX } from '../../common/settings/customer-bot';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import {
  OutboxConsumer,
  type OutboxHandler,
} from '../../common/outbox/outbox-consumer';
import { businessDayAtHour, qualityCallTime } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import { QualityComplaintsService } from './quality-complaints.service';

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
    private readonly complaints: QualityComplaintsService,
  ) {}

  // Xato YUTILMAYDI: navbat uni ushlaydi, yozadi va qayta uradi.
  async handle(event: OrderActivityEvent): Promise<void> {
    if (event.activityType === OrderActivityType.CUSTOMER_RATED) {
      await this.applyBotRating(event.companyId, event.orderId);
      // Past baho — sifat SHIKOYATI (bor bo'lsa o'shanga qo'shiladi).
      await this.complaints.openFromBot(event.companyId, event.orderId);
      return;
    }
    await this.scheduleQualityCall(event.companyId, event.orderId);
  }

  /**
   * Mijoz botda baholagan bo'lsa sifat qo'ng'irog'i shu bahoga moslanadi —
   * ikki alohida sifat tizimi (bot yulduzlari ↔ operator qo'ng'irog'i)
   * bitta ish bo'lsin:
   * - 4–5 ⭐ — qo'ng'iroq «Rozi» bo'lib O'ZI yopiladi (`operator_id` bo'sh =
   *   botdan yopilgan). Mijozdan javobini bilib turib yana so'rash uni
   *   bezovta qilardi, operator vaqti esa bekor ketardi;
   * - 1–3 ⭐ — qo'ng'iroq qoladi va DARHOL navbatga chiqadi (ertangi soatni
   *   kutmaydi); kartada baho va izoh turadi, operator muammoni bilib
   *   qo'ng'iroq qiladi.
   * Qo'ng'iroq hali yaratilmagan bo'lsa (`scheduleQualityCall`) o'sha yerda
   * shu qoida qo'llanadi. Ikkala yo'l ham IDEMPOTENT: faqat PENDING qatorga
   * tegiladi.
   */
  private async applyBotRating(
    companyId: string,
    orderId: string,
  ): Promise<void> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      select: ['id', 'customerRating'],
    });
    if (!order?.customerRating) return;
    const followUp = await this.followUpRepo.findOne({
      where: {
        companyId,
        orderId,
        kind: FollowUpKind.QUALITY,
        status: CustomerFollowUpStatus.PENDING,
      },
    });
    if (!followUp) return;
    this.fitToBotRating(followUp, order.customerRating);
    await this.followUpRepo.save(followUp);
  }

  /** Baho bo'yicha qo'ng'iroq holati — yaratishda ham, keyin ham bir xil. */
  private fitToBotRating(followUp: CustomerFollowUp, rating: number): void {
    if (rating > LOW_RATING_MAX) {
      followUp.status = CustomerFollowUpStatus.COMPLETED;
      followUp.completedAt = new Date();
      followUp.satisfaction = CustomerSatisfaction.SATISFIED;
      followUp.hasComplaint = false;
      return;
    }
    const now = new Date();
    if (followUp.scheduledAt.getTime() > now.getTime()) {
      followUp.scheduledAt = now;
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

    // Yetkazilgandan N soat keyin, ish vaqtida (sozlama; odatiy — ertasi kuni).
    const [callHour, delayHours] = await Promise.all([
      this.timings.valueOf(companyId, COMPANY_TIMINGS.QUALITY_CALL_HOUR),
      this.timings.valueOf(companyId, COMPANY_TIMINGS.QUALITY_CALL_DELAY_HOURS),
    ]);
    const scheduledAt = qualityCallTime(order.deliveredAt ?? new Date(), delayHours, callHour);

    // Bir mijozga o'sha kunga allaqachon PENDING sifat qo'ng'irog'i bo'lsa — takrorlamaymiz
    // (split/qisman yetkazishda bir kunda bir nechta qo'ng'iroq bo'lmasligi uchun).
    const sameDay = await this.followUpRepo.findOne({
      where: {
        companyId,
        customerId: order.customerId,
        kind: FollowUpKind.QUALITY,
        status: CustomerFollowUpStatus.PENDING,
        scheduledAt: Between(
          businessDayAtHour(scheduledAt, 0, 0),
          businessDayAtHour(scheduledAt, 1, 0),
        ),
      },
    });
    if (sameDay) return;

    // Topshirishda e'tiroz yozilgan (yoki mijoz allaqachon shikoyat qilgan) —
    // ish «Shikoyatlar» da, mijozga yana «yoqdimi?» deb qo'ng'iroq qilinmaydi.
    if (await this.complaints.hasOpen(companyId, orderId)) return;

    // Doimiy mijozni har buyurtmada bezovta qilmaymiz: oxirgi 30 kunda
    // sifat qo'ng'irog'i yakunlangan (yoki botda yaxshi baholagan) mijozga
    // yana qo'ng'iroq yo'q — botda past baho qo'ysa shikoyat baribir ochiladi.
    if (!order.customerRating || order.customerRating > LOW_RATING_MAX) {
      const recent = await this.followUpRepo
        .createQueryBuilder('f')
        .where('f.companyId = :companyId', { companyId })
        .andWhere('f.customerId = :customerId', { customerId: order.customerId })
        .andWhere('f.kind = :kind', { kind: FollowUpKind.QUALITY })
        .andWhere('f.status = :done', { done: CustomerFollowUpStatus.COMPLETED })
        .andWhere("f.completedAt >= now() - interval '30 days'")
        .getCount();
      if (recent > 0) return;
    }

    const followUp = this.followUpRepo.create({
      companyId,
      customerId: order.customerId,
      operatorId: null,
      kind: FollowUpKind.QUALITY,
      scheduledAt,
      status: CustomerFollowUpStatus.PENDING,
      orderId,
    });
    // Mijoz botda allaqachon baholagan bo'lishi mumkin (baho tez keladi).
    if (order.customerRating) {
      this.fitToBotRating(followUp, order.customerRating);
    }
    await this.followUpRepo.save(followUp);
  }
}
