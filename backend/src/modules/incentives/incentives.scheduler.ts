import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IncentivesService } from './incentives.service';

/**
 * Har 5 daqiqada:
 * - tugagan kunlarni hisoblaydi (kun bir marta — noyob indeks; server
 *   o'chgan bo'lsa oxirgi 7 kun to'ldiriladi);
 * - bugun jamoa pog'onaga yetgan bo'lsa xabar beradi (pog'ona boshiga
 *   bir marta — claim kaliti).
 */
@Injectable()
export class IncentivesScheduler {
  private readonly logger = new Logger(IncentivesScheduler.name);
  private running = false;

  constructor(private readonly incentives: IncentivesService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.incentives.evaluateDue();
      await this.incentives.notifyReached();
    } catch (err) {
      this.logger.error(`Rag‘bat skaneri xatoligi: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }
}
