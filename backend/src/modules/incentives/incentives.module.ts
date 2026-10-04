import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncentiveRule } from '../../entities/incentive-rule.entity';
import { IncentiveRuleVersion } from '../../entities/incentive-rule-version.entity';
import { IncentiveDay } from '../../entities/incentive-day.entity';
import { IncentiveAward } from '../../entities/incentive-award.entity';
import { User } from '../../entities/user.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { LedgerModule } from '../ledger/ledger.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { IncentivesController } from './incentives.controller';
import { IncentivesScheduler } from './incentives.scheduler';
import { IncentivesService } from './incentives.service';

/**
 * Rag'bat qoidalari. PayrollModule ni IMPORT QILMAYDI: pul mukofot yozuvi
 * (`payroll_adjustments`, `incentive_award_id`) bo'lib tushadi va hisobni
 * payroll o'zi o'qiydi — aylanma bog'lanish bo'lmaydi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      IncentiveRule,
      IncentiveRuleVersion,
      IncentiveDay,
      IncentiveAward,
      User,
      NotificationReminder,
    ]),
    LedgerModule,
    NotificationsModule,
  ],
  controllers: [IncentivesController],
  providers: [IncentivesService, IncentivesScheduler],
  exports: [IncentivesService],
})
export class IncentivesModule {}
