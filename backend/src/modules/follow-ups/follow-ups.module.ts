import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerCallLog } from '../../entities/customer-call-log.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { QualityComplaint } from '../../entities/quality-complaint.entity';
import { QualityComplaintsService } from './quality-complaints.service';
import { QualityComplaintsController } from './quality-complaints.controller';
import { CustomersModule } from '../customers/customers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrdersModule } from '../orders/orders.module';
import { OrderRequestsModule } from '../order-requests/order-requests.module';
import { CustomerCallLogsService } from './customer-call-logs.service';
import { FollowUpsController } from './follow-ups.controller';
import { FollowUpsService } from './follow-ups.service';
import { QualityFollowUpHandler } from './quality-follow-up.handler';
import { SalesFollowUpConversionHandler } from './sales-follow-up-conversion.handler';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CustomerFollowUp,
      CustomerCallLog,
      User,
      Order,
      Company,
      QualityComplaint,
    ]),
    CustomersModule,
    OrdersModule,
    NotificationsModule,
    OrderRequestsModule,
  ],
  controllers: [FollowUpsController, QualityComplaintsController],
  providers: [
    FollowUpsService,
    CustomerCallLogsService,
    QualityFollowUpHandler,
    SalesFollowUpConversionHandler,
    QualityComplaintsService,
  ],
  exports: [
    FollowUpsService,
    CustomerCallLogsService,
    // AI yordamchi «ochiq shikoyatlar» ni shundan o'qiydi.
    QualityComplaintsService,
    // Navbat moduli shu handler'larni yig'adi.
    QualityFollowUpHandler,
    SalesFollowUpConversionHandler,
  ],
})
export class FollowUpsModule {}
