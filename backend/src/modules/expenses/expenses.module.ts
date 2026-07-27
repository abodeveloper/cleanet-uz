import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Expense } from '../../entities/expense.entity';
import { User } from '../../entities/user.entity';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';
import { LedgerModule } from '../ledger/ledger.module';
import { PeriodLockModule } from '../../common/services/period-lock.module';
import { FinancialAuditModule } from '../../common/services/financial-audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Expense, User]),
    LedgerModule,
    PeriodLockModule,
    FinancialAuditModule,
  ],
  controllers: [ExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
