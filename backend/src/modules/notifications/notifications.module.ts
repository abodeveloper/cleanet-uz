import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from '../../entities/notification.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { CompanyNotificationSettings } from '../../entities/company-notification-settings.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Company } from '../../entities/company.entity';
import { TelegramChatPref } from '../../entities/telegram-chat-pref.entity';
import { UserPushToken } from '../../entities/user-push-token.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { NotificationRouterService } from './notification-router.service';
import { NotificationRecipientsService } from './notification-recipients.service';
import { NotificationSchedulerService } from './notification-scheduler.service';
import { NotificationOutboxHandler } from './notification-outbox.handler';
import { NotificationDispatcher } from './channels/notification-dispatcher.service';
import { EXTERNAL_CHANNELS } from './channels/notification-channel.interface';
import { SmsChannel } from './channels/sms.channel';
import { TelegramChannel } from './channels/telegram.channel';
import { PushChannel } from './channels/push.channel';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { SmsModule } from '../sms/sms.module';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import { RoutingService } from '../driver-tracking/routing.service';
import { CustomerEtaService } from './customer-eta.service';
import { CustomerFeedPurge, CustomerFeedService } from './customer-feed.service';
import { CustomerAppMessage } from '../../entities/customer-app-message.entity';

@Module({
  imports: [
    PlatformSettingsModule,
    SmsModule,
    TypeOrmModule.forFeature([
      TelegramChatPref,
      Notification,
      NotificationReminder,
      CompanyNotificationSettings,
      Order,
      OrderItem,
      // «Buyurtma tayyor» mijozga bir marta — oldingi o'tishlar jurnaldan.
      OrderActivityLog,
      User,
      Customer,
      CustomerFollowUp,
      Company,
      UserPushToken,
      // Kechikkan yo'qotish tergovi eslatmasi shu jadvalni o'qiydi.
      OrderItemLossCase,
      CustomerAppMessage,
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationSettingsService,
    NotificationPreferencesService,
    NotificationRouterService,
    CustomerEtaService,
    // DriverTrackingModule emas — tsikl bo‘lmasin; RoutingService mustaqil.
    RoutingService,
    NotificationRecipientsService,
    NotificationSchedulerService,
    NotificationOutboxHandler,
    NotificationDispatcher,
    SmsChannel,
    TelegramChannel,
    PushChannel,
    CustomerFeedService,
    CustomerFeedPurge,
    {
      // Barcha tashqi kanallarni bitta massiv sifatida dispatcher'ga beramiz.
      provide: EXTERNAL_CHANNELS,
      useFactory: (sms: SmsChannel, telegram: TelegramChannel) => [
        sms,
        telegram,
      ],
      inject: [SmsChannel, TelegramChannel],
    },
  ],
  exports: [
    // Navbat moduli shu handler'ni yig'adi.
    NotificationOutboxHandler,
    NotificationsService,
    NotificationRecipientsService,
    NotificationSettingsService,
    PushChannel,
    // Kabinet «Xabarlar» lentasi — bot ham yozadi (so'rov bekor qilindi).
    CustomerFeedService,
  ],
})
export class NotificationsModule {}
