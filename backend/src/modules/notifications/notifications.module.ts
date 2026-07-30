import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from '../../entities/notification.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { CompanyNotificationSettings } from '../../entities/company-notification-settings.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Company } from '../../entities/company.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationRouterService } from './notification-router.service';
import { NotificationRecipientsService } from './notification-recipients.service';
import { NotificationEventsListener } from './notification-events.listener';
import { NotificationSchedulerService } from './notification-scheduler.service';
import { NotificationStreamService } from './notification-stream.service';
import { NotificationDispatcher } from './channels/notification-dispatcher.service';
import { EXTERNAL_CHANNELS } from './channels/notification-channel.interface';
import { SmsChannel } from './channels/sms.channel';
import { TelegramChannel } from './channels/telegram.channel';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';

@Module({
  imports: [
    PlatformSettingsModule,
    TypeOrmModule.forFeature([
      Notification,
      NotificationReminder,
      CompanyNotificationSettings,
      Order,
      User,
      Customer,
      CustomerFollowUp,
      Company,
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationSettingsService,
    NotificationRouterService,
    NotificationRecipientsService,
    NotificationEventsListener,
    NotificationSchedulerService,
    NotificationStreamService,
    NotificationDispatcher,
    SmsChannel,
    TelegramChannel,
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
  exports: [NotificationsService, NotificationRecipientsService],
})
export class NotificationsModule {}
