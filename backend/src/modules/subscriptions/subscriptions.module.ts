import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import { User } from '../../entities/user.entity';
import { CompaniesModule } from '../companies/companies.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SubscriptionSchedulerService } from './subscription-scheduler.service';
import {
  CompanySubscriptionController,
  SubscriptionStatusController,
} from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [
    CompaniesModule,
    DomainAuditModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Company,
      SubscriptionInvoice,
      NotificationReminder,
      User,
    ]),
  ],
  controllers: [SubscriptionStatusController, CompanySubscriptionController],
  providers: [SubscriptionsService, SubscriptionSchedulerService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
