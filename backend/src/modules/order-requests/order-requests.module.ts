import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrderRequestsController } from './order-requests.controller';
import { OrderRequestsService } from './order-requests.service';
import { OperatorDayService } from './operator-day.service';
import { MissedCallRequestsService } from './missed-call-requests.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CustomerOrderRequest,
      Company,
      Customer,
      Order,
      User,
      NotificationReminder,
    ]),
    NotificationsModule,
  ],
  controllers: [OrderRequestsController],
  providers: [
    OrderRequestsService,
    MissedCallRequestsService,
    OperatorDayService,
  ],
  exports: [OrderRequestsService],
})
export class OrderRequestsModule {}
