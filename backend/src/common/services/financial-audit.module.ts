import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { FinancialAuditService } from './financial-audit.service';

/** Moliyaviy audit jurnali xizmatini ta'minlaydi (TenantService global). */
@Module({
  imports: [TypeOrmModule.forFeature([FinancialAuditLog])],
  providers: [FinancialAuditService],
  exports: [FinancialAuditService],
})
export class FinancialAuditModule {}
