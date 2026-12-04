import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CompanyPlan } from '../../entities/company-plan.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CompanyEntitlementsController } from './company-entitlements.controller';
import { CompanyEntitlementsService } from './company-entitlements.service';
import { CompanyPlansController } from './company-plans.controller';
import { CompanyPlansService } from './company-plans.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Company, CompanyPlan]),
    PlatformSettingsModule,
    DomainAuditModule,
  ],
  controllers: [CompanyEntitlementsController, CompanyPlansController],
  providers: [CompanyEntitlementsService, CompanyPlansService],
  exports: [CompanyEntitlementsService],
})
export class CompanyEntitlementsModule {}
