import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DriverTrackingService } from './driver-tracking.service';

/** Muddati o'tgan joy nuqtalarini kechasi tozalaydi. */
@Injectable()
export class DriverTrackingScheduler {
  private readonly logger = new Logger(DriverTrackingScheduler.name);

  constructor(private readonly tracking: DriverTrackingService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purge(): Promise<void> {
    try {
      const removed = await this.tracking.purgeExpired();
      if (removed) this.logger.log(`Eski joy nuqtalari o'chirildi: ${removed}`);
    } catch (err) {
      this.logger.error(`Joy nuqtalarini tozalash xatoligi: ${String(err)}`);
    }
  }
}
