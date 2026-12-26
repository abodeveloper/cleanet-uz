import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer } from '../../entities/customer.entity';
import { CustomerLocationUpdate } from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { PaymentsModule } from '../payments/payments.module';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { CustomerAddress } from '../../entities/customer-address.entity';
import { CustomerAddressesService } from '../customer-app/customer-addresses.service';
import { CustomerStaffAddressesService } from './customer-staff-addresses.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Customer,
      Order,
      CustomerLocationUpdate,
      CustomerAddress,
    ]),
    forwardRef(() => PaymentsModule),
    DomainAuditModule,
  ],
  controllers: [CustomersController],
  providers: [
    CustomersService,
    CustomerAddressesService,
    CustomerStaffAddressesService,
  ],
  exports: [CustomersService],
})
export class CustomersModule {}
