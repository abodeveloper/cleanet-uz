import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { CompensationBaseRate } from '../../entities/compensation-base-rate.entity';
import { Payroll } from '../../entities/payroll.entity';
import { PayrollEntry } from '../../entities/payroll-entry.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { StaffLiability } from '../../entities/staff-liability.entity';
import { Service } from '../../entities/service.entity';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { PayrollService } from './payroll.service';
import { PayReceiptService } from './pay-receipt.service';
import { EmployeePayReceipt } from '../../entities/employee-pay-receipt.entity';
import { SelfPayoutService } from './self-payout.service';
import { SelfPayoutRequest } from '../../entities/self-payout-request.entity';
import { PayReadinessService } from './pay-readiness.service';
import { PayrollCloseScheduler } from './payroll-close.scheduler';
import { PayRateChange } from '../../entities/pay-rate-change.entity';
import { PayRateChangeService } from './rate-change/pay-rate-change.service';
import { PayRateChangeScheduler } from './rate-change/pay-rate-change.scheduler';
import { RewashPenaltyModule } from './rewash-penalty.module';
import { PayrollController } from './payroll.controller';
import { RewashOverviewService } from './rewash-overview.service';
import { LedgerModule } from '../ledger/ledger.module';
import { ExpensesModule } from '../expenses/expenses.module';
import { PeriodLockModule } from '../../common/services/period-lock.module';
import { FinancialAuditModule } from '../../common/services/financial-audit.module';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { LossesModule } from '../losses/losses.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PayrollSettings,
      CompensationPlan,
      CompensationBaseRate,
      Payroll,
      PayrollEntry,
      OrderItemWorkLog,
      OrderItem,
      Order,
      User,
      Expense,
      EmployeePayment,
      PayrollAdjustment,
      Service,
      Company,
      NotificationReminder,
      StaffLiability,
      OrderActivityLog,
      EventOutbox,
      PayRateChange,
      EmploymentPeriod,
      SelfPayoutRequest,
      EmployeePayReceipt,
    ]),
    LedgerModule,
    RewashPenaltyModule,
    ExpensesModule,
    PeriodLockModule,
    FinancialAuditModule,
    DomainAuditModule,
    // Buyumga bog'langan jarima yo'qotish ishiga ham bog'lanadi.
    LossesModule,
    NotificationsModule,
  ],
  controllers: [PayrollController],
  providers: [
    PayrollService,
    SelfPayoutService,
    PayReceiptService,
    PayrollCloseScheduler,
    OrderActivityLogService,
    PayRateChangeService,
    PayRateChangeScheduler,
    RewashOverviewService,
    PayReadinessService,
  ],
  // Buyurtma sohalari qaytarish paytida jarima yozadi — shuning uchun
  // servis shu yerdan ham chiqariladi (OrdersModule PayrollModule ni
  // allaqachon import qiladi).
  // Xizmat tahriri ham ish tarifini o'zgartiradi — o'sha eshikdan o'tsin.
  // Ishni boshlash/tayinlashda ish haqi tayyorligi tekshiriladi.
  exports: [
    PayrollService,
    PayRateChangeService,
    PayReadinessService,
    // AI: xodim o'ziga qaytgan ishlarni so'raydi (`my_rewash`).
    RewashOverviewService,
    RewashPenaltyModule,
  ],
})
export class PayrollModule {}
