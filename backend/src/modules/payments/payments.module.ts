import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { Payment } from '../../entities/payment.entity';
import { WaiverRequest } from '../../entities/waiver-request.entity';
import { StaffLiability } from '../../entities/staff-liability.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { User } from '../../entities/user.entity';
import { PaymentsController } from './payments.controller';
import { PlatformOrderClickController } from './platform-order-click.controller';
import { CashHandoverShort } from '../../entities/cash-handover-short.entity';
import { CashHandoverService } from './cash-handover.service';
import { PaymentsService } from './payments.service';
import { WaiverRequestsService } from './waiver-requests.service';
import { PaymentSchedulerService } from './payment-scheduler.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { PayrollModule } from '../payroll/payroll.module';
import { LedgerModule } from '../ledger/ledger.module';
import { FinancialAuditModule } from '../../common/services/financial-audit.module';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { CompanyRahmatModule } from '../rahmat/company-rahmat.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Payment,
      Order,
      Customer,
      OrderItem,
      User,
      OrderActivityLog,
      EventOutbox,
      Company,
      WaiverRequest,
      StaffLiability,
      PayrollAdjustment,
      CashHandoverShort,
    ]),
    NotificationsModule,
    PayrollModule,
    LedgerModule,
    FinancialAuditModule,
    DomainAuditModule,
    CompanyRahmatModule,
  ],
  controllers: [PaymentsController, PlatformOrderClickController],
  providers: [
    CashHandoverService,
    PaymentsService,
    WaiverRequestsService,
    OrderActivityLogService,
    PaymentSchedulerService,
  ],
  exports: [PaymentsService, WaiverRequestsService],
})
export class PaymentsModule {}
