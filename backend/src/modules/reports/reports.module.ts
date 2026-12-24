import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer } from '../../entities/customer.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { CustomerCallLog } from '../../entities/customer-call-log.entity';
import { User } from '../../entities/user.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { Service } from '../../entities/service.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import { PayrollModule } from '../payroll/payroll.module';
import { LedgerModule } from '../ledger/ledger.module';
import { FinancialAuditModule } from '../../common/services/financial-audit.module';
import { ReportsController } from './reports.controller';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { ReportsService } from './reports.service';
import { CashCloseService } from './cash-close.service';
import { PlaceStatementService } from './place-statement.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      Customer,
      Payment,
      OrderItem,
      OrderActivityLog,
      Expense,
      OrderItemWorkLog,
      CustomerFollowUp,
      CustomerCallLog,
      User,
      EmployeePayment,
      CashCloseRecord,
      MoneyPlace,
      MoneyTransfer,
      Service,
      OrderItemLossCase,
    ]),
    PayrollModule,
    LedgerModule,
    FinancialAuditModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService, CashCloseService, PlaceStatementService],
  exports: [ReportsService, CashCloseService],
})
export class ReportsModule {}
