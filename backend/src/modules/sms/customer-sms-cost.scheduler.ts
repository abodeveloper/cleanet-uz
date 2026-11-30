import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CustomerSmsService } from './customer-sms.service';

/** Tannarx rejimidagi korxonalar: ketgan xizmat SMS'larini Eskiz narxi bilan yakunlash. */
@Injectable()
export class CustomerSmsCostScheduler {
  private readonly logger = new Logger(CustomerSmsCostScheduler.name);
  private running = false;

  constructor(private readonly sms: CustomerSmsService) {}

  @Cron('*/5 * * * *')
  async tick() {
    // Oldingi aylanish tugamagan bo'lsa (Eskiz sekin) — ustma-ust ishlamasin.
    if (this.running) return;
    this.running = true;
    try {
      await this.sms.settleServiceCosts();
    } catch (err) {
      this.logger.warn(
        `Xizmat SMS narxlarini yakunlab bo'lmadi: ${String(err)}`,
      );
    } finally {
      this.running = false;
    }
  }
}
