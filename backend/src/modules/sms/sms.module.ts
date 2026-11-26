import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { CompanySmsTemplate } from '../../entities/company-sms-template.entity';
import { CompanySmsTemplatesService } from './company-sms-templates.service';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CustomerSmsService } from './customer-sms.service';
import { EskizSmsService } from './eskiz-sms.service';
import { PlatformSmsController } from './platform-sms.controller';

@Module({
  imports: [
    PlatformSettingsModule,
    TypeOrmModule.forFeature([SmsMessage, Company, CompanySmsTemplate]),
  ],
  controllers: [PlatformSmsController],
  providers: [EskizSmsService, CustomerSmsService, CompanySmsTemplatesService],
  exports: [EskizSmsService, CustomerSmsService, CompanySmsTemplatesService],
})
export class SmsModule {}
