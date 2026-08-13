import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { Payment } from '../../entities/payment.entity';
import { User } from '../../entities/user.entity';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PayrollModule } from '../payroll/payroll.module';
import { LedgerModule } from '../ledger/ledger.module';
import { FinancialAuditModule } from '../../common/services/financial-audit.module';
import { DomainAuditModule } from '../../common/services/domain-audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Payment,
      Order,
      Customer,
      OrderItem,
      User,
      OrderActivityLog,
      Company,
    ]),
    PayrollModule,
    LedgerModule,
    FinancialAuditModule,
    DomainAuditModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, OrderActivityLogService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
