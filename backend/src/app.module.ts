import { CompanyEntitlementsModule } from './modules/entitlements/company-entitlements.module';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { CompanySubscriptionGuard } from './common/guards/company-subscription.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TenantInterceptor } from './common/interceptors/tenant.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AuthModule } from './modules/auth/auth.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { UsersModule } from './modules/users/users.module';
import { CustomersModule } from './modules/customers/customers.module';
import { RulesModule } from './modules/rules/rules.module';
import { ReadinessModule } from './modules/readiness/readiness.module';
import { ServicesModule } from './modules/services/services.module';
import { OrdersModule } from './modules/orders/orders.module';
import { LossesModule } from './modules/losses/losses.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SeedModule } from './modules/seed/seed.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { FaceAuthModule } from './modules/face-auth/face-auth.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AttendanceLeaveModule } from './modules/attendance/attendance-leave.module';
import { ReportsModule } from './modules/reports/reports.module';
import { OperationsModule } from './modules/operations/operations.module';
import { DispatchModule } from './modules/dispatch/dispatch.module';
import { FollowUpsModule } from './modules/follow-ups/follow-ups.module';
import { MarketingModule } from './modules/marketing/marketing.module';
import { OrderRequestsModule } from './modules/order-requests/order-requests.module';
import { OutboxModule } from './common/outbox/outbox.module';
import { PlatformOutboxModule } from './modules/platform-outbox/platform-outbox.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { IncentivesModule } from './modules/incentives/incentives.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { TelegramBotModule } from './modules/telegram-bot/telegram-bot.module';
import { CustomerAppModule } from './modules/customer-app/customer-app.module';
import { CustomerFamilyModule } from './modules/customer-family/customer-family.module';
import { PortfolioModule } from './modules/portfolio/portfolio.module';
import { AnnouncementsModule } from './modules/announcements/announcements.module';
import { ArticlesModule } from './modules/articles/articles.module';
import { DriverTrackingModule } from './modules/driver-tracking/driver-tracking.module';
import { TelephonyModule } from './modules/telephony/telephony.module';
import { PlatformSettingsModule } from './modules/platform-settings/platform-settings.module';
import { MetaModule } from './modules/meta/meta.module';
import { PlatformDashboardModule } from './modules/platform-dashboard/platform-dashboard.module';
import { PlatformAuditModule } from './modules/platform-audit/platform-audit.module';
import { PlatformPaymentsModule } from './modules/platform-payments/platform-payments.module';
import { AiAssistantModule } from './modules/ai-assistant/ai-assistant.module';
import { CustomerBotAiModule } from './modules/customer-bot-ai/customer-bot-ai.module';
import { SmsModule } from './modules/sms/sms.module';
import { SmsBalanceModule } from './modules/sms-balance/sms-balance.module';
import { SmsAlertsModule } from './modules/sms-alerts/sms-alerts.module';
import { PromoSmsModule } from './modules/promo-sms/promo-sms.module';
import { PromotionsModule } from './modules/promotions/promotions.module';
import { BonusModule } from './modules/bonus/bonus.module';
import { ClickModule } from './modules/click/click.module';
import { RahmatModule } from './modules/rahmat/rahmat.module';
import { CommonModule } from './common/common.module';
import { SecurityAuditModule } from './common/services/security-audit.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 300 }]),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    DatabaseModule,
    CommonModule,
    SecurityAuditModule,
    AuthModule,
    CompaniesModule,
    SubscriptionsModule,
    UsersModule,
    CustomersModule,
    ServicesModule,
    RulesModule,
    ReadinessModule,
    OrdersModule,
    LossesModule,
    PaymentsModule,
    SeedModule,
    UploadsModule,
    FaceAuthModule,
    AttendanceModule,
    AttendanceLeaveModule,
    ReportsModule,
    OperationsModule,
    DispatchModule,
    FollowUpsModule,
    OrderRequestsModule,
    MarketingModule,
    OutboxModule,
    PlatformOutboxModule,
    ExpensesModule,
    PayrollModule,
    IncentivesModule,
    LedgerModule,
    NotificationsModule,
    PlatformSettingsModule,
    CompanyEntitlementsModule,
    MetaModule,
    PlatformDashboardModule,
    PlatformAuditModule,
    PlatformPaymentsModule,
    TelegramBotModule,
    CustomerAppModule,
    CustomerFamilyModule,
    PortfolioModule,
    AnnouncementsModule,
    ArticlesModule,
    DriverTrackingModule,
    TelephonyModule,
    AiAssistantModule,
    CustomerBotAiModule,
    SmsModule,
    SmsBalanceModule,
    SmsAlertsModule,
    PromoSmsModule,
    PromotionsModule,
    BonusModule,
    ClickModule,
    RahmatModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CompanySubscriptionGuard,
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantInterceptor,
    },
  ],
})
export class AppModule {}
