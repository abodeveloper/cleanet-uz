import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SmsBalanceService } from './sms-balance.service';

/** Prepare qilinmagan eski Click to'ldirish urinishlarini yopadi. */
@Injectable()
export class SmsBalanceScheduler {
  private readonly logger = new Logger(SmsBalanceScheduler.name);

  constructor(private readonly balance: SmsBalanceService) {}

  @Cron('17 * * * *')
  async expire() {
    try {
      await this.balance.expireStale();
    } catch (err) {
      this.logger.warn(`SMS to'ldirish urinishlarini yopib bo'lmadi: ${String(err)}`);
    }
  }
}
