import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PaymentsService } from './payments.service';

/**
 * Onlayn Click havolalarini buyurtma holatiga moslash: qoldiqdan katta
 * havola kamaytiriladi, keraksizi yopiladi. Havolaning muddati YO'Q —
 * buyurtma hayoti bilan yashaydi.
 */
@Injectable()
export class PaymentSchedulerService {
  private readonly logger = new Logger(PaymentSchedulerService.name);

  constructor(private readonly payments: PaymentsService) {}

  /**
   * Har daqiqa — narx o'zgarsa yoki buyurtma bekor qilinsa havola uzoq
   * eski summada qolmasin (so'rov faqat ochiq Click qatorlarini o'qiydi).
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async expireClickLinks(): Promise<void> {
    try {
      const { cancelled, unresolved } =
        await this.payments.expireStaleClickPayments();
      if (cancelled > 0) {
        this.logger.log(`Click havola moslandi (kamaytirildi/yopildi): ${cancelled}`);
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
