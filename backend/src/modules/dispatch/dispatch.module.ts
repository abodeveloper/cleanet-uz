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
import { BreakdownController } from './breakdown.controller';
import { BreakdownService } from './breakdown.service';
import { CargoHandoff } from '../../entities/cargo-handoff.entity';
import { VehicleFault } from '../../entities/vehicle-fault.entity';
import { DispatchController } from './dispatch.controller';
import { DispatchScheduler } from './dispatch.scheduler';
import { OrderDispatchService } from './order-dispatch.service';
import { DriverDutyService } from './driver-duty.service';
import { DispatchRequestsService } from './dispatch-requests.service';
import { OrderTransferService } from './order-transfer.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CargoHandoff,
      DriverDutyDay,
      NotificationReminder,
      OrderDriverReturn,
      OrderReturnRequest,
      OrderTransferRequest,
      VehicleFault,
    ]),
    OperationsModule,
    OrdersModule,
    PayrollModule,
    NotificationsModule,
  ],
  controllers: [DispatchController, BreakdownController],
  providers: [
    OrderDispatchService,
    DriverDutyService,
    DispatchRequestsService,
    OrderTransferService,
    BreakdownService,
    DispatchScheduler,
  ],
  exports: [OrderDispatchService],
})
export class DispatchModule {}
