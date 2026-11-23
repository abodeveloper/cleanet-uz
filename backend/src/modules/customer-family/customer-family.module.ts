import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFamilyLink } from '../../entities/customer-family-link.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { CustomerFamilyController } from './customer-family.controller';
import { CustomerFamilyService } from './customer-family.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CustomerFamilyLink, Customer, Company]),
    DomainAuditModule,
    NotificationsModule,
  ],
  controllers: [CustomerFamilyController],
  providers: [CustomerFamilyService],
  exports: [CustomerFamilyService],
})
export class CustomerFamilyModule {}
