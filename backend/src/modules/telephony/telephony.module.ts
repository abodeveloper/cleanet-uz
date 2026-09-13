import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { TelephonyCall } from '../../entities/telephony-call.entity';
import { User } from '../../entities/user.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { TelephonyProviderRegistry } from './providers/telephony-provider.registry';
import { RecordingStorageService } from './recording-storage.service';
import { LocalDiskDriver } from './storage/local-disk.driver';
import { RECORDING_STORAGE_DRIVER } from './storage/recording-storage.driver';
import { ZadarmaProvider } from './providers/zadarma.provider';
import { TelephonyController } from './telephony.controller';
import { TelephonyWebhookController } from './telephony-webhook.controller';
import { TelephonyService } from './telephony.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TelephonyCall, Company, Customer, User]),
    PlatformSettingsModule,
  ],
  controllers: [TelephonyController, TelephonyWebhookController],
  providers: [
    TelephonyService,
    RecordingStorageService,
    TelephonyProviderRegistry,
    ZadarmaProvider,
    LocalDiskDriver,
    {
      // Saqlagich turi shu yerda tanlanadi. S3'ga o'tilganda faqat shu
      // provayder o'zgaradi — servis va controller tegilmaydi.
      provide: RECORDING_STORAGE_DRIVER,
      useExisting: LocalDiskDriver,
    },
  ],
  exports: [TelephonyService],
})
export class TelephonyModule {}
