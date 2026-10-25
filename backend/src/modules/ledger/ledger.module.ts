import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { OwnerMovement } from '../../entities/owner-movement.entity';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { CashShiftCount } from '../../entities/cash-shift-count.entity';
import { CashShiftService } from './cash-shift.service';
import { User } from '../../entities/user.entity';
import { PeriodLockModule } from '../../common/services/period-lock.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LedgerController } from './ledger.controller';
import { LedgerService } from './ledger.service';
import { MoneyController } from './money.controller';
import { MoneyPlaceResolver } from './money-place-resolver.service';
import { MoneyPlacesService } from './money-places.service';
import { OwnerMoneyService } from './owner-money.service';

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
      OwnerMovement,
      CashCloseRecord,
      CashShiftCount,
      User,
    ]),
    PeriodLockModule,
    NotificationsModule,
  ],
  controllers: [LedgerController, MoneyController],
  providers: [
    LedgerService,
    MoneyPlaceResolver,
    MoneyPlacesService,
    OwnerMoneyService,
    CashShiftService,
  ],
  exports: [
    LedgerService,
    MoneyPlaceResolver,
    MoneyPlacesService,
    OwnerMoneyService,
  ],
})
export class LedgerModule {}
