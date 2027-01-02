import { AiTalkSession } from '../../entities/ai-talk-session.entity';
import { AssistantTalkController } from './talk/assistant-talk.controller';
import { AssistantTalkService } from './talk/assistant-talk.service';
import { GeminiLiveClient } from './talk/gemini-live.client';
import { AssistantMoneyActionsService } from './actions/assistant-money-actions.service';
import { AssistantActionUse } from '../../entities/assistant-action-use.entity';
import { Customer } from '../../entities/customer.entity';
import { CompanyRahmatModule } from '../rahmat/company-rahmat.module';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAssistantLog } from '../../entities/ai-assistant-log.entity';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { ReportsModule } from '../reports/reports.module';
import { OrdersModule } from '../orders/orders.module';
import { CustomersModule } from '../customers/customers.module';
import { ExpensesModule } from '../expenses/expenses.module';
import { RulesModule } from '../rules/rules.module';
import { CompanyAiSettingsController } from './company-ai/company-ai-settings.controller';
import { CompanyAiSettingsService } from './company-ai/company-ai-settings.service';
import { AiAssistantController } from './ai-assistant.controller';
import { AiAssistantService } from './ai-assistant.service';
import { AiAssistantLogService } from './ai-assistant-log.service';
import { AssistantAnswerCacheService } from './assistant-answer-cache.service';
import { AssistantPersonService } from './assistant-person.service';
import { AzureSpeechClient } from './azure-speech.client';
import { SpeechToTextService } from './speech-to-text.service';
import { EmbeddingClient } from './embedding.client';
import { GeminiClient } from './gemini.client';
import { AnthropicClient } from './llm/anthropic.client';
import { DeepInfraClient } from './llm/deepinfra.client';
import { LlmClient } from './llm/llm.client';
import { AiUsageService } from './llm/ai-usage.service';
import { AiUsageDay } from '../../entities/ai-usage-day.entity';
import { BusinessDayStat } from '../../entities/business-day-stat.entity';
import { BusinessFinding } from '../../entities/business-finding.entity';
import { BusinessFindingsService } from './health/business-findings.service';
import { BusinessWeeklyBriefService } from './health/business-weekly-brief.service';
import { WorkshopBriefService } from './health/workshop-brief.service';
import { SystemTextService } from './llm/system-text.service';
import { AiInsightsController } from './ai-insights.controller';
import { BusinessStatsService } from './analytics/business-stats.service';
import { InsightsAreasService } from './analytics/insights-areas.service';
import { BusinessForecastService } from './analytics/business-forecast.service';
import { KnowledgeRetrieverService } from './knowledge-retriever.service';
import { CompanyRulesRetrieverService } from './company-rules-retriever.service';
import { AssistantDataToolsService } from './tools/assistant-data-tools.service';
import { AssistantExploreToolsService } from './tools/assistant-explore-tools.service';
import { AssistantMarketingToolsService } from './tools/assistant-marketing-tools.service';
import { SmsModule } from '../sms/sms.module';
import { SmsBalanceModule } from '../sms-balance/sms-balance.module';
import { PromoSmsModule } from '../promo-sms/promo-sms.module';
import { PromotionsModule } from '../promotions/promotions.module';
import { BonusModule } from '../bonus/bonus.module';
import { AssistantToolPlannerService } from './tools/assistant-tool-planner.service';
import { BusinessHealthService } from './health/business-health.service';
import { BusinessInsightsService } from './health/business-insights.service';
import { BusinessHealthNotifier } from './health/business-health-notifier.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { FollowUpsModule } from '../follow-ups/follow-ups.module';
import { DriverTrackingModule } from '../driver-tracking/driver-tracking.module';
import { LedgerModule } from '../ledger/ledger.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { LossesModule } from '../losses/losses.module';
import { PayrollModule } from '../payroll/payroll.module';
import { PaymentsModule } from '../payments/payments.module';
import { OrderRequestsModule } from '../order-requests/order-requests.module';
import { OperationsModule } from '../operations/operations.module';
import { ReadinessModule } from '../readiness/readiness.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { ServicesModule } from '../services/services.module';
import { IncentivesModule } from '../incentives/incentives.module';
import { MarketingModule } from '../marketing/marketing.module';
import { AssistantReportService } from './actions/assistant-report.service';
import { TelephonyModule } from '../telephony/telephony.module';
import { AssistantOwnToolsService } from './tools/assistant-own-tools.service';
import { AssistantDeskToolsService } from './tools/assistant-desk-tools.service';
import { AssistantTeamToolsService } from './tools/assistant-team-tools.service';
import { JwtModule } from '@nestjs/jwt';
import { Order } from '../../entities/order.entity';
import { AssistantActionService } from './actions/assistant-action.service';
import { AssistantActionUseService } from './actions/assistant-action-use.service';
import { AssistantCustomerFinderService } from './actions/assistant-customer-finder.service';
import { AssistantContactService } from './actions/assistant-contact.service';
import { AssistantOrderActionsService } from './actions/assistant-order-actions.service';
import { AssistantApprovalActionsService } from './actions/assistant-approval-actions.service';
import { AssistantAttendanceActionsService } from './actions/assistant-attendance-actions.service';
import { AssistantCustomerMessageService } from './actions/assistant-customer-message.service';
import { AssistantLeadActionsService } from './actions/assistant-lead-actions.service';
import { AssistantChangeActionsService } from './actions/assistant-change-actions.service';
import { AssistantScheduleActionsService } from './actions/assistant-schedule-actions.service';
import { AssistantWatchService } from './actions/assistant-watch.service';
import { AssistantAlertsService } from './actions/assistant-alerts.service';
import { AssistantReminderService } from './actions/assistant-reminder.service';
import { AssistantReminder } from '../../entities/assistant-reminder.entity';
import { AssistantMemory } from '../../entities/assistant-memory.entity';
import { AssistantMemoryService } from './memory/assistant-memory.service';
import { AssistantMetricWatch } from '../../entities/assistant-metric-watch.entity';
import { AssistantMetricWatchService } from './actions/assistant-metric-watch.service';
import { AssistantThread } from '../../entities/assistant-thread.entity';
import { AssistantThreadsService } from './threads/assistant-threads.service';
import { AssistantThreadsController } from './threads/assistant-threads.controller';
import { AssistantWatch } from '../../entities/assistant-watch.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';

@Module({
  imports: [
    DomainAuditModule,
    PlatformSettingsModule,
    ReportsModule,
    OrdersModule,
    CustomersModule,
    ExpensesModule,
    RulesModule,
    NotificationsModule,
    FollowUpsModule,
    DriverTrackingModule,
    LedgerModule,
    AttendanceModule,
    LossesModule,
    PayrollModule,
    PaymentsModule,
    OrderRequestsModule,
    OperationsModule,
    ReadinessModule,
    SubscriptionsModule,
    ServicesModule,
    IncentivesModule,
    TelephonyModule,
    MarketingModule,
    SmsModule,
    SmsBalanceModule,
    PromotionsModule,
    PromoSmsModule,
    BonusModule,
    // AI pul amallari: Click havolasi va mijoz botiga yuborish.
    CompanyRahmatModule,
    // TelegramBotModule ↔ AiAssistantModule sikli: ikkala tomon forwardRef
    // (Telegram → AI oqimi uchun). Aylanmasiz DI rezolvyutsiya.
    forwardRef(() => TelegramBotModule),
    JwtModule.register({}),
    TypeOrmModule.forFeature([
      AiAssistantLog,
      AiUsageDay,
      AiTalkSession,
      BusinessDayStat,
      BusinessFinding,
      Company,
      User,
      NotificationReminder,
      Order,
      AssistantWatch,
      AssistantReminder,
      AssistantMemory,
      AssistantMetricWatch,
      AssistantThread,
      AssistantActionUse,
      Customer,
    ]),
  ],
  controllers: [
    AiAssistantController,
    AiInsightsController,
    CompanyAiSettingsController,
    AssistantThreadsController,
    AssistantTalkController,
  ],
  providers: [
    AssistantMoneyActionsService,
    AssistantOrderActionsService,
    AssistantScheduleActionsService,
    AssistantChangeActionsService,
    AssistantLeadActionsService,
    AssistantCustomerMessageService,
    AssistantAttendanceActionsService,
    AssistantApprovalActionsService,
    AssistantCustomerFinderService,
    AssistantContactService,
    AssistantActionUseService,
    AiAssistantService,
    CompanyAiSettingsService,
    AiAssistantLogService,
    AssistantAnswerCacheService,
    AssistantPersonService,
    GeminiClient,
    AzureSpeechClient,
    SpeechToTextService,
    EmbeddingClient,
    AnthropicClient,
    DeepInfraClient,
    LlmClient,
    AiUsageService,
    BusinessStatsService,
    BusinessForecastService,
    InsightsAreasService,
    BusinessFindingsService,
    BusinessWeeklyBriefService,
    SystemTextService,
    WorkshopBriefService,
    KnowledgeRetrieverService,
    CompanyRulesRetrieverService,
    AssistantDataToolsService,
    AssistantExploreToolsService,
    AssistantMarketingToolsService,
    AssistantOwnToolsService,
    AssistantTeamToolsService,
    AssistantDeskToolsService,
    AssistantToolPlannerService,
    BusinessHealthService,
    BusinessInsightsService,
    BusinessHealthNotifier,
    AssistantActionService,
    AssistantWatchService,
    AssistantAlertsService,
    AssistantReminderService,
    AssistantMemoryService,
    AssistantReportService,
    AssistantMetricWatchService,
    AssistantThreadsService,
    AssistantTalkService,
    GeminiLiveClient,
  ],
  exports: [
    AiAssistantService,
    // Telegram → AI oqimi: action taklifini tasdiqlash (`confirm`) shu servisda.
    AssistantActionService,
    CompanyAiSettingsService,
    // Mijoz boti AI'si (`CustomerBotAiModule`) — bir xil provayder va sarf hisobi.
    LlmClient,
    AiUsageService,
    // Mijozning ovozli xabari (bot) — xodim diktovkasi bilan bir yo'l.
    SpeechToTextService,
    // «AI yozib bersin» (maqola) — hisob va chegara shu yerda.
    SystemTextService,
  ],
})
export class AiAssistantModule {}
