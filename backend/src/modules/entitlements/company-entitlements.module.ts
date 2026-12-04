import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CompanyEntitlementsController } from './company-entitlements.controller';
import { CompanyEntitlementsService } from './company-entitlements.service';

@Module({
  imports: [TypeOrmModule.forFeature([Company]), PlatformSettingsModule],
  controllers: [CompanyEntitlementsController],
  providers: [CompanyEntitlementsService],
  exports: [CompanyEntitlementsService],
})
export class CompanyEntitlementsModule {}
