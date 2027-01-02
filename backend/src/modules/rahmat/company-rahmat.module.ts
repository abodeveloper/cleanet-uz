import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CompanyClickModule } from '../click/company-click.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CompanyOnlinePayService } from './company-online-pay.service';
import { CompanyRahmatController } from './company-rahmat.controller';
import { CompanyRahmatService } from './company-rahmat.service';
import { RahmatClient } from './rahmat.client';

/**
 * Korxona sozlamasi va «qaysi onlayn to'lov» qarori. To'lov xabari alohida
 * (`RahmatModule`) — Payments bilan aylanma bog'lanish bo'lmasin.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Company]),
    PlatformSettingsModule,
    CompanyClickModule,
  ],
  controllers: [CompanyRahmatController],
  providers: [RahmatClient, CompanyRahmatService, CompanyOnlinePayService],
  exports: [RahmatClient, CompanyRahmatService, CompanyOnlinePayService],
})
export class CompanyRahmatModule {}
