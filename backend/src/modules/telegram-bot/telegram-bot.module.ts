import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerLocationUpdate } from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { TelegramBotSession } from '../../entities/telegram-bot-session.entity';
import { TelegramLinkToken } from '../../entities/telegram-link-token.entity';
import { User } from '../../entities/user.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { TelegramApiService } from './telegram-api.service';
import { TelegramBotService } from './telegram-bot.service';
import { TelegramLinkController } from './telegram-link.controller';
import { TelegramLinkService } from './telegram-link.service';
import { TelegramSessionService } from './telegram-session.service';
import { TelegramWebhookController } from './telegram-webhook.controller';
import { PlatformTelegramController } from './platform-telegram.controller';

@Module({
  imports: [
    PlatformSettingsModule,
    TypeOrmModule.forFeature([
      User,
      Customer,
      Company,
      Order,
      CustomerLocationUpdate,
      TelegramBotSession,
      TelegramLinkToken,
    ]),
  ],
  controllers: [
    TelegramWebhookController,
    TelegramLinkController,
    PlatformTelegramController,
  ],
  providers: [
    TelegramApiService,
    TelegramSessionService,
    TelegramLinkService,
    TelegramBotService,
  ],
  exports: [TelegramApiService, TelegramBotService, TelegramLinkService],
})
export class TelegramBotModule {}
