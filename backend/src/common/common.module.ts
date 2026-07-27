import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../entities/company.entity';
import { OrderSequence } from '../entities/order-sequence.entity';
import { CompanyAccessService } from './services/company-access.service';
import { OrderLifecycleService } from './services/order-lifecycle.service';
import { OrderNumberService } from './services/order-number.service';
import { TenantService } from './services/tenant.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([OrderSequence, Company])],
  providers: [
    TenantService,
    OrderLifecycleService,
    OrderNumberService,
    CompanyAccessService,
  ],
  exports: [
    TenantService,
    OrderLifecycleService,
    OrderNumberService,
    CompanyAccessService,
  ],
})
export class CommonModule {}
