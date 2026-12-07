import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { SmsModule } from '../sms/sms.module';
import { PlatformSmsOverviewService } from './platform-sms-overview.service';
import { PlatformSmsHealthController } from './platform-sms-health.controller';
import { SmsAlertsService } from './sms-alerts.service';

/**
 * SMS balansi ogohlantirishlari va super admin tekshiruvlari. Alohida modul:
 * `NotificationsModule` → `SmsModule` → `SmsBalanceModule` zanjiriga bildirishnoma
 * qo'shilsa aylana bog'liqlik bo'lardi.
 */
@Module({
  imports: [
    NotificationsModule,
    PlatformSettingsModule,
    SmsModule,
    TypeOrmModule.forFeature([NotificationReminder, User]),
  ],
  controllers: [PlatformSmsHealthController],
  providers: [SmsAlertsService, PlatformSmsOverviewService],
})
export class SmsAlertsModule {}
