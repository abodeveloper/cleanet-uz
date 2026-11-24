import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CustomerSmsService } from './customer-sms.service';
import { EskizSmsService } from './eskiz-sms.service';
import { PlatformSmsController } from './platform-sms.controller';

@Module({
  imports: [
    PlatformSettingsModule,
    TypeOrmModule.forFeature([SmsMessage, Company]),
  ],
  controllers: [PlatformSmsController],
  providers: [EskizSmsService, CustomerSmsService],
  exports: [EskizSmsService, CustomerSmsService],
})
export class SmsModule {}
