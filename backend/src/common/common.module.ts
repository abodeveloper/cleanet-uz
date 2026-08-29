import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../entities/company.entity';
import { PlatformSettings } from '../entities/platform-settings.entity';
import { User } from '../entities/user.entity';
import { OrderSequence } from '../entities/order-sequence.entity';
import { CompanyAccessService } from './services/company-access.service';
import { PlatformTenantService } from './services/platform-tenant.service';
import { OrderLifecycleService } from './services/order-lifecycle.service';
import { OrderNumberService } from './services/order-number.service';
import { CompanyFieldRulesService } from './services/company-field-rules.service';
import { CompanyPermissionsService } from './services/company-permissions.service';
import { RealtimeStreamService } from './services/realtime-stream.service';
import { TenantService } from './services/tenant.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([OrderSequence, Company, PlatformSettings, User]),
  ],
  providers: [
    TenantService,
    RealtimeStreamService,
    CompanyPermissionsService,
    CompanyFieldRulesService,
    OrderLifecycleService,
    OrderNumberService,
    CompanyAccessService,
    PlatformTenantService,
  ],
  exports: [
    TenantService,
    RealtimeStreamService,
    CompanyPermissionsService,
    CompanyFieldRulesService,
    OrderLifecycleService,
    OrderNumberService,
    CompanyAccessService,
    PlatformTenantService,
  ],
})
export class CommonModule {}
