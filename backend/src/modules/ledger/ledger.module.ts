import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { LedgerController } from './ledger.controller';
import { LedgerService } from './ledger.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LedgerEntry,
      Payment,
      Expense,
      EmployeePayment,
      PayrollAdjustment,
    ]),
  ],
  controllers: [LedgerController],
  providers: [LedgerService],
  exports: [LedgerService],
})
export class LedgerModule {}
