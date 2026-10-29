import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { OrderDispatchService } from './order-dispatch.service';
import { OrderTransferService } from './order-transfer.service';

/**
 * Har daqiqa: avtomatik usuldagi korxonalarda navbat taqsimlanadi
 * (`OrderDispatchService.tick`) va javobsiz berish takliflari eskiradi.
 */
@Injectable()
export class DispatchScheduler {
  private readonly logger = new Logger(DispatchScheduler.name);
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly dispatch: OrderDispatchService,
    private readonly transfers: OrderTransferService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    // Oldingi tik hali tugamagan bo'lsa (yo'l hisobi sekin) — ikkinchisi kutmaydi.
    if (this.running) return;
    this.running = true;
    try {
      await this.transfers.expireDue();
      const companies: { id: string }[] = await this.dataSource.query(
        `SELECT id FROM companies
          WHERE is_active = true AND dispatch_rules ->> 'mode' = 'auto'`,
      );
      for (const { id } of companies) {
        try {
          await this.dispatch.tick(id);
        } catch (err) {
          this.logger.error(`Taqsimlash yiqildi (${id})`, err as Error);
        }
      }
    } catch (err) {
      this.logger.error('Taqsimlash tiki yiqildi', err as Error);
    } finally {
      this.running = false;
    }
  }
}
