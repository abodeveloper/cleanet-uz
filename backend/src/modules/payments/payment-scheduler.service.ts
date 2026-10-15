import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PaymentsService } from './payments.service';

/**
 * Onlayn Click PENDING tozalash: to'lab bo'lmaydigan havola yopiladi,
 * qolganlari faqat `CLICK_LINK_MAX_AGE_DAYS` dan keyin (axlat).
 */
@Injectable()
export class PaymentSchedulerService {
  private readonly logger = new Logger(PaymentSchedulerService.name);

  constructor(private readonly payments: PaymentsService) {}

  /** 10 daqiqada bir — to'lab bo'lmaydigan havola uzoq «kutilmoqda» qolmasin. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async expireClickLinks(): Promise<void> {
    try {
      const { cancelled, unresolved } =
        await this.payments.expireStaleClickPayments();
      if (cancelled > 0) {
        this.logger.log(`Click PENDING muddati o‘tdi: ${cancelled}`);
      }
      if (unresolved > 0) {
        this.logger.warn(
          `Click Prepare bor, Complete yo‘q: ${unresolved} ta — ` +
            'reconcile yoki Click kabinetini tekshiring',
        );
      }
    } catch (err) {
      this.logger.error(`Click PENDING tozalash xatoligi: ${String(err)}`);
    }
  }

  /** Prepare+PENDING — Merchant API orqali Complete yetmaganlarini tortib olish. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async reconcilePreparedClick(): Promise<void> {
    try {
      const { confirmed, rejected, skipped } =
        await this.payments.reconcileStalePreparedClickPayments();
      if (confirmed > 0 || rejected > 0) {
        this.logger.log(
          `Click reconcile: tasdiq=${confirmed}, yopilgan=${rejected}, o‘tkazilgan=${skipped}`,
        );
      }
    } catch (err) {
      this.logger.error(`Click reconcile xatoligi: ${String(err)}`);
    }
  }
}
