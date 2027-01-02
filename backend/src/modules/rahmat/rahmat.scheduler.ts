import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RahmatPayService } from './rahmat-pay.service';

@Injectable()
export class RahmatScheduler {
  private readonly logger = new Logger(RahmatScheduler.name);
  private readonly running = new Set<string>();

  constructor(private readonly rahmat: RahmatPayService) {}

  /** Har daqiqa: keraksiz hisob uzoq ochiq tursa mijoz bekorga to'laydi. */
  @Cron(CronExpression.EVERY_MINUTE)
  closeStaleInvoices(): Promise<void> {
    return this.once('yopish', async () => {
      await this.rahmat.closeStaleInvoices();
    });
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  reconcile(): Promise<void> {
    return this.once('solishtirish', async () => {
      const { issues } = await this.rahmat.reconcile();
      if (issues) this.logger.warn(`Rahmat bilan farq: ${issues} ta to'lov`);
    });
  }

  /** Rahmat sekin javob bersa bitta ish ustma-ust ishga tushmasin. */
  private async once(name: string, job: () => Promise<void>): Promise<void> {
    if (this.running.has(name)) return;
    this.running.add(name);
    try {
      await job();
    } catch (err) {
      this.logger.error(`Rahmat ${name} xatoligi: ${String(err)}`);
    } finally {
      this.running.delete(name);
    }
  }
}
