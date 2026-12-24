import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { PromoSmsCampaign } from '../../entities/promo-sms-campaign.entity';
import { PromoSmsDelivery } from '../../entities/promo-sms-delivery.entity';
import { PromoSmsTemplate } from '../../entities/promo-sms-template.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { SmsBalanceModule } from '../sms-balance/sms-balance.module';
import { SmsModule } from '../sms/sms.module';
import { EskizCallbackController, PromoSmsController } from './promo-sms.controller';
import { PromoSmsSenderService } from './promo-sms-sender.service';
import { PromoSmsService } from './promo-sms.service';

/**
 * SMS xabarnoma (reklama SMS tarqatmasi). E'lonlardan alohida — e'lonlar
 * moduli SMS'ga tegmaydi (guard: `announcement-rules.spec.ts`).
 */
@Module({
  imports: [
    SmsModule,
    SmsBalanceModule,
    PlatformSettingsModule,
    TypeOrmModule.forFeature([PromoSmsCampaign, PromoSmsTemplate, PromoSmsDelivery, Company]),
  ],
  controllers: [PromoSmsController, EskizCallbackController],
  providers: [PromoSmsService, PromoSmsSenderService],
  // AI yordamchi reklama natijasini shu servisdan o'qiydi.
  exports: [PromoSmsService],
})
export class PromoSmsModule {}
