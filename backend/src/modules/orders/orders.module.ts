import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer } from '../../entities/customer.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Order } from '../../entities/order.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { PaymentsModule } from '../payments/payments.module';
import { PayrollModule } from '../payroll/payroll.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      OrderItemWasher,
      OrderItemPackager,
      OrderItemWorkLog,
      Customer,
      Service,
      User,
      OrderActivityLog,
    ]),
    PaymentsModule,
    PayrollModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService, OrderActivityLogService],
  exports: [OrdersService, OrderActivityLogService],
})
export class OrdersModule {}
