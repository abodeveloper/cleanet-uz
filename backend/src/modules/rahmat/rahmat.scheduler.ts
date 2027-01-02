import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RahmatPayService } from './rahmat-pay.service';

@Injectable()
export class RahmatScheduler {
  private readonly logger = new Logger(RahmatScheduler.name);
  private running = false;

  constructor(private readonly rahmat: RahmatPayService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async reconcile(): Promise<void> {
    // Rahmat sekin javob bersa navbatdagi ishga tushish ustma-ust kelmasin.
    if (this.running) return;
    this.running = true;
    try {
      const { confirmed, issues } = await this.rahmat.reconcile();
      if (confirmed || issues) {
        this.logger.warn(
          `Rahmat solishtirish: tasdiq=${confirmed}, farq=${issues}`,
        );
      }
    } catch (err) {
      this.logger.error(`Rahmat solishtirish xatoligi: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }
}
