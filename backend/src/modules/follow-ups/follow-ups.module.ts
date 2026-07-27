import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerCallLog } from '../../entities/customer-call-log.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { CustomersModule } from '../customers/customers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrdersModule } from '../orders/orders.module';
import { CustomerCallLogsService } from './customer-call-logs.service';
import { FollowUpsController } from './follow-ups.controller';
import { FollowUpsService } from './follow-ups.service';
import { QualityFollowUpListener } from './quality-follow-up.listener';
import { SalesFollowUpConversionListener } from './sales-follow-up-conversion.listener';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CustomerFollowUp,
      CustomerCallLog,
      User,
      Order,
      Company,
    ]),
    CustomersModule,
    OrdersModule,
    NotificationsModule,
  ],
  controllers: [FollowUpsController],
  providers: [
    FollowUpsService,
    CustomerCallLogsService,
    QualityFollowUpListener,
    SalesFollowUpConversionListener,
  ],
  exports: [FollowUpsService, CustomerCallLogsService],
})
export class FollowUpsModule {}
