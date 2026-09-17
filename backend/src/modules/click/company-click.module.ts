import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CompanyClickController } from './company-click.controller';
import { CompanyClickService } from './company-click.service';

/**
 * Korxona Click onlayn sozlamalari.
 * Subscriptions/webhook dan ajratilgan — Payments bilan aylanma bog‘lanmasin.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Company]), PlatformSettingsModule],
  controllers: [CompanyClickController],
  providers: [CompanyClickService],
  exports: [CompanyClickService],
})
export class CompanyClickModule {}
