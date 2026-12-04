import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../entities/company.entity';
import { PlatformSettings } from '../entities/platform-settings.entity';
import { User } from '../entities/user.entity';
import { OrderSequence } from '../entities/order-sequence.entity';
import { CompanyAccessService } from './services/company-access.service';
import { PlatformTenantService } from './services/platform-tenant.service';
import { CompanyFeaturesService } from './services/company-features.service';
import { CompanyPlan } from '../entities/company-plan.entity';
import { OrderLifecycleService } from './services/order-lifecycle.service';
import { OrderNumberService } from './services/order-number.service';
import { CompanyFieldRulesService } from './services/company-field-rules.service';
import { CompanyTimingsService } from './services/company-timings.service';
import { OrderPromiseService } from './services/order-promise.service';
import { CompanyPermissionsService } from './services/company-permissions.service';
import { RealtimeStreamService } from './services/realtime-stream.service';
import { UserPresenceService } from './services/user-presence.service';
import { TenantService } from './services/tenant.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrderSequence,
      Company,
      CompanyPlan,
      PlatformSettings,
      User,
    ]),
  ],
  providers: [
    TenantService,
    RealtimeStreamService,
    UserPresenceService,
    CompanyPermissionsService,
    CompanyFieldRulesService,
    CompanyTimingsService,
    OrderPromiseService,
    OrderLifecycleService,
    OrderNumberService,
    CompanyAccessService,
    PlatformTenantService,
    CompanyFeaturesService,
  ],
  exports: [
    TenantService,
    RealtimeStreamService,
    UserPresenceService,
    CompanyPermissionsService,
    CompanyFieldRulesService,
    CompanyTimingsService,
    OrderPromiseService,
    OrderLifecycleService,
    OrderNumberService,
    CompanyAccessService,
    PlatformTenantService,
    CompanyFeaturesService,
  ],
})
export class CommonModule {}
