import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { Company } from '../../entities/company.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { PlatformSmsBalanceController, SmsBalanceController } from './sms-balance.controller';
import { SmsBalanceScheduler } from './sms-balance.scheduler';
import { SmsBalanceService } from './sms-balance.service';

/**
 * Korxona SMS balansi. Faqat TypeORM, platforma sozlamalari va jurnalga
 * bog'liq — Click (webhook) va keyinroq e'lonlar uni import qiladi.
 */
@Module({
  imports: [
    PlatformSettingsModule,
    DomainAuditModule,
    TypeOrmModule.forFeature([SmsTopup, SmsBalanceEntry, Company]),
  ],
  controllers: [SmsBalanceController, PlatformSmsBalanceController],
  providers: [SmsBalanceService, SmsBalanceScheduler],
  exports: [SmsBalanceService],
})
export class SmsBalanceModule {}
