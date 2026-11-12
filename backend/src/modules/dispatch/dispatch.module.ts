import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderDriverReturn } from '../../entities/order-driver-return.entity';
import { DriverDutyDay } from '../../entities/driver-duty-day.entity';
import { OrderReturnRequest } from '../../entities/order-return-request.entity';
import { OrderTransferRequest } from '../../entities/order-transfer-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OperationsModule } from '../operations/operations.module';
import { OrdersModule } from '../orders/orders.module';
import { PayrollModule } from '../payroll/payroll.module';
import { DispatchController } from './dispatch.controller';
import { DispatchScheduler } from './dispatch.scheduler';
import { OrderDispatchService } from './order-dispatch.service';
import { DriverDutyService } from './driver-duty.service';
import { DispatchRequestsService } from './dispatch-requests.service';
import { OrderTransferService } from './order-transfer.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DriverDutyDay,
      NotificationReminder,
      OrderDriverReturn,
      OrderReturnRequest,
      OrderTransferRequest,
    ]),
    OperationsModule,
    OrdersModule,
    PayrollModule,
    NotificationsModule,
  ],
  controllers: [DispatchController],
  providers: [
    OrderDispatchService,
    DriverDutyService,
    DispatchRequestsService,
    OrderTransferService,
    DispatchScheduler,
  ],
  exports: [OrderDispatchService],
})
export class DispatchModule {}
