import { Module } from '@nestjs/common';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { EskizSmsService } from './eskiz-sms.service';
import { PlatformSmsController } from './platform-sms.controller';

@Module({
  imports: [PlatformSettingsModule],
  controllers: [PlatformSmsController],
  providers: [EskizSmsService],
  exports: [EskizSmsService],
})
export class SmsModule {}
