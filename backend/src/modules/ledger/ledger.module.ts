import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { User } from '../../entities/user.entity';
import { PeriodLockModule } from '../../common/services/period-lock.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LedgerController } from './ledger.controller';
import { LedgerService } from './ledger.service';
import { MoneyController } from './money.controller';
import { MoneyPlaceResolver } from './money-place-resolver.service';
import { MoneyPlacesService } from './money-places.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LedgerEntry,
      Payment,
      Expense,
      EmployeePayment,
      PayrollAdjustment,
      MoneyPlace,
      MoneyTransfer,
      CashCloseRecord,
      User,
    ]),
    PeriodLockModule,
    NotificationsModule,
  ],
  controllers: [LedgerController, MoneyController],
  providers: [LedgerService, MoneyPlaceResolver, MoneyPlacesService],
  exports: [LedgerService, MoneyPlaceResolver],
})
export class LedgerModule {}
