import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { LossCaseService } from './loss-case.service';
import { LossesController } from './losses.controller';
import { LossesService } from './losses.service';

/**
 * `LossCaseService` boshqa modullarga ham eksport qilinadi: yo'qotish ishi
 * buyum yo'qolgan JOYDA ochiladi (`modules/orders`) va tovon/jarima
 * yozilganda bog'lanadi (`expenses`, `payroll`).
 *
 * Bog'lanish yo'nalishi bitta tomonga: bu modul `modules/orders` ni
 * BILMAYDI — aks holda aylanma bog'lanish chiqardi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrderItemLossCase,
      Company,
      OrderActivityLog,
      EventOutbox,
    ]),
  ],
  controllers: [LossesController],
  providers: [LossesService, LossCaseService, OrderActivityLogService],
  exports: [LossesService, LossCaseService],
})
export class LossesModule {}
