import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PayRateChangeService } from './pay-rate-change.service';

/**
 * Rejalashtirilgan ish tarifini kuchga kiritadi — HAR DAQIQADA.
 *
 * Tarif ish tugagan paytda buyumga yoziladi, ya'ni «ertadan» tanlangan
 * o'zgarish 00:00 da qo'llanmasa, yarim tundan keyin tugagan ish ESKI
 * narxda yozilardi. Daqiqalik oraliq shu kechikishni bir daqiqagacha
 * qisqartiradi; so'rov indeksli va odatda bo'sh.
 */
@Injectable()
export class PayRateChangeScheduler {
  private readonly logger = new Logger(PayRateChangeScheduler.name);
  private running = false;

  constructor(private readonly rateChanges: PayRateChangeService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.rateChanges.applyDue();
    } catch (err) {
      this.logger.error(`Tarif rejasi skaneri xatoligi: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }
}
