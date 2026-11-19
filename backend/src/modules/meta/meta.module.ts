import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { InstagramConnectService } from './instagram-connect.service';
import { InstagramController } from './instagram.controller';
import { InstagramInboxService } from './instagram-inbox.service';
import { InstagramThreadService } from './instagram-thread.service';
import { MetaGraphClient } from './meta-graph.client';
import { MetaWebhookController } from './meta-webhook.controller';
import { MetaWebhookJournal } from './meta-webhook-journal';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CompanyInstagramAccount,
      InstagramMessage,
      CustomerOrderRequest,
    ]),
    PlatformSettingsModule,
    NotificationsModule,
  ],
  controllers: [MetaWebhookController, InstagramController],
  providers: [
    MetaGraphClient,
    InstagramInboxService,
    InstagramConnectService,
    InstagramThreadService,
    MetaWebhookJournal,
  ],
})
export class MetaModule {}
