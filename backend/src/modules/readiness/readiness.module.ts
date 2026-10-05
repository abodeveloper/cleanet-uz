import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { PayrollModule } from '../payroll/payroll.module';
import { ReadinessController } from './readiness.controller';
import { ReadinessService } from './readiness.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Company,
      Service,
      User,
      CompensationPlan,
      MoneyPlace,
    ]),
    DomainAuditModule,
    PayrollModule,
  ],
  controllers: [ReadinessController],
  providers: [ReadinessService],
})
export class ReadinessModule {}
