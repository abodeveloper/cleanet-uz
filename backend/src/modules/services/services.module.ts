import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Service } from '../../entities/service.entity';
import { Company } from '../../entities/company.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';
import { WashLinesController } from './wash-lines.controller';
import { WashLinesService } from './wash-lines.service';
import { PlaceAreasController } from './place-areas.controller';
import { PlaceAreasService } from './place-areas.service';
import { PayrollModule } from '../payroll/payroll.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Service, Company]),
    DomainAuditModule,
    // Ish tarifi o'zgarishi `PayRateChangeService` orqali (qachondan + xabar).
    PayrollModule,
  ],
  controllers: [ServicesController, WashLinesController, PlaceAreasController],
  providers: [ServicesService, WashLinesService, PlaceAreasService],
  exports: [ServicesService],
})
export class ServicesModule {}
