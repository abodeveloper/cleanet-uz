import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { SmsBalanceModule } from '../sms-balance/sms-balance.module';
import { CustomerSmsService } from './customer-sms.service';
import { EskizSmsService } from './eskiz-sms.service';
import { CustomerSmsCostScheduler } from './customer-sms-cost.scheduler';
import { PlatformSmsController } from './platform-sms.controller';
import { SmsCodeTemplatesService } from './sms-code-templates.service';

@Module({
  imports: [
    PlatformSettingsModule,
    SmsBalanceModule,
    TypeOrmModule.forFeature([SmsMessage, Company]),
  ],
  controllers: [PlatformSmsController],
  providers: [
    EskizSmsService,
    CustomerSmsService,
    CustomerSmsCostScheduler,
    SmsCodeTemplatesService,
  ],
  exports: [EskizSmsService, CustomerSmsService, SmsCodeTemplatesService],
})
export class SmsModule {}
