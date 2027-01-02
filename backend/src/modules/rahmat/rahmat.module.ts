import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Payment } from '../../entities/payment.entity';
import { PaymentsModule } from '../payments/payments.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CompanyRahmatModule } from './company-rahmat.module';
import { RahmatPayController } from './rahmat-pay.controller';
import { RahmatPayService } from './rahmat-pay.service';
import { RahmatScheduler } from './rahmat.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Company]),
    PlatformSettingsModule,
    CompanyRahmatModule,
    PaymentsModule,
  ],
  controllers: [RahmatPayController],
  providers: [RahmatPayService, RahmatScheduler],
})
export class RahmatModule {}
