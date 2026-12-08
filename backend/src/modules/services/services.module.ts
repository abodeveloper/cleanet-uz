import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Service } from '../../entities/service.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';
import { WashLinesController } from './wash-lines.controller';
import { WashLinesService } from './wash-lines.service';
import { PayrollModule } from '../payroll/payroll.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Service]),
    DomainAuditModule,
    // Ish tarifi o'zgarishi `PayRateChangeService` orqali (qachondan + xabar).
    PayrollModule,
  ],
  controllers: [ServicesController, WashLinesController],
  providers: [ServicesService, WashLinesService],
  exports: [ServicesService],
})
export class ServicesModule {}
