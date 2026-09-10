import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Expense } from '../../entities/expense.entity';
import { User } from '../../entities/user.entity';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';
import { ExpenseReimbursementService } from './expense-reimbursement.service';
import { LedgerModule } from '../ledger/ledger.module';
import { PeriodLockModule } from '../../common/services/period-lock.module';
import { FinancialAuditModule } from '../../common/services/financial-audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LossesModule } from '../losses/losses.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Expense, User]),
    LedgerModule,
    PeriodLockModule,
    FinancialAuditModule,
    NotificationsModule,
    // Tovon buyumga bog'langan bo'lsa — yo'qotish ishiga ham bog'lanadi.
    LossesModule,
  ],
  controllers: [ExpensesController],
  providers: [ExpensesService, ExpenseReimbursementService],
  exports: [ExpensesService, ExpenseReimbursementService],
})
export class ExpensesModule {}
