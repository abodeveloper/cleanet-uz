import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnnouncementSmsDelivery } from '../../entities/announcement-sms-delivery.entity';
import { Announcement } from '../../entities/announcement.entity';
import { Company } from '../../entities/company.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { SmsBalanceModule } from '../sms-balance/sms-balance.module';
import { SmsModule } from '../sms/sms.module';
import { AnnouncementSmsController, EskizCallbackController } from './announcement-sms.controller';
import { AnnouncementSmsSenderService } from './announcement-sms-sender.service';
import { AnnouncementSmsService } from './announcement-sms.service';

/**
 * E'lonning SMS (reklama) kanali. E'lonlar moduli SMS'ga tegmaydi — bu
 * modul alohida (guard: `announcement-rules.spec.ts`).
 */
@Module({
  imports: [
    SmsModule,
    SmsBalanceModule,
    PlatformSettingsModule,
    TypeOrmModule.forFeature([Announcement, AnnouncementSmsDelivery, Company]),
  ],
  controllers: [AnnouncementSmsController, EskizCallbackController],
  providers: [AnnouncementSmsService, AnnouncementSmsSenderService],
})
export class AnnouncementSmsModule {}
