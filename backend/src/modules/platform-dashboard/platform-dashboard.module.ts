import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import { CompaniesModule } from '../companies/companies.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { PlatformDashboardController } from './platform-dashboard.controller';
import { PlatformDashboardService } from './platform-dashboard.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Company, SubscriptionInvoice]),
    CompaniesModule,
    PlatformSettingsModule,
  ],
  controllers: [PlatformDashboardController],
  providers: [PlatformDashboardService],
})
export class PlatformDashboardModule {}
