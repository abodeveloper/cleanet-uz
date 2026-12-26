import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { OrderRequestNote } from '../../entities/order-request-note.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrderRequestsModule } from '../order-requests/order-requests.module';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { InstagramAiAgentService } from './instagram-ai-agent.service';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { InstagramConnectService } from './instagram-connect.service';
import { InstagramConversationsService } from './instagram-conversations.service';
import { InstagramController } from './instagram.controller';
import { InstagramInboxService } from './instagram-inbox.service';
import { InstagramThreadService } from './instagram-thread.service';
import { LeadNudgeService } from './lead-nudge.service';
import { MetaGraphClient } from './meta-graph.client';
import { MetaWebhookController } from './meta-webhook.controller';
import { MetaWebhookJournal } from './meta-webhook-journal';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CompanyInstagramAccount,
      InstagramMessage,
      CustomerOrderRequest,
      Company,
      Customer,
      OrderRequestNote,
    ]),
    PlatformSettingsModule,
    NotificationsModule,
    // Instagram AI agenti: bot AI bilan bir ma'lumot manbasi va model ko'prigi,
    // telefon biriktirish — murojaat qoidasi bilan.
    TelegramBotModule,
    OrderRequestsModule,
  ],
  controllers: [MetaWebhookController, InstagramController],
  providers: [
    MetaGraphClient,
    InstagramInboxService,
    InstagramConnectService,
    InstagramThreadService,
    InstagramConversationsService,
    MetaWebhookJournal,
    InstagramAiAgentService,
    LeadNudgeService,
  ],
})
export class MetaModule {}
