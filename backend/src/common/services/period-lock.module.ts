import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { PeriodLockService } from './period-lock.service';

/**
 * Davr blokirovkasi xizmatini (PeriodLockService) ta'minlaydi.
 * TenantService global CommonModule'dan keladi.
 */
@Module({
  imports: [TypeOrmModule.forFeature([CashCloseRecord])],
  providers: [PeriodLockService],
  exports: [PeriodLockService],
})
export class PeriodLockModule {}
