import { Module } from '@nestjs/common';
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
import { AiAssistantController } from './ai-assistant.controller';
import { AiAssistantService } from './ai-assistant.service';
import { AiAssistantLogService } from './ai-assistant-log.service';
import { AssistantAnswerCacheService } from './assistant-answer-cache.service';
import { GeminiClient } from './gemini.client';
import { KnowledgeRetrieverService } from './knowledge-retriever.service';
import { CompanyRulesRetrieverService } from './company-rules-retriever.service';
import { AssistantDataToolsService } from './tools/assistant-data-tools.service';
import { AssistantToolPlannerService } from './tools/assistant-tool-planner.service';

@Module({
  imports: [
    PlatformSettingsModule,
    ReportsModule,
    OrdersModule,
    CustomersModule,
    ExpensesModule,
    RulesModule,
    TypeOrmModule.forFeature([AiAssistantLog, Company, User]),
  ],
  controllers: [AiAssistantController],
  providers: [
    AiAssistantService,
    AiAssistantLogService,
    AssistantAnswerCacheService,
    GeminiClient,
    KnowledgeRetrieverService,
    CompanyRulesRetrieverService,
    AssistantDataToolsService,
    AssistantToolPlannerService,
  ],
  exports: [AiAssistantService],
})
export class AiAssistantModule {}
