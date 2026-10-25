import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { OpsStreamListener } from './ops-stream.listener';

@Module({
  imports: [TypeOrmModule.forFeature([Order, OrderItem, User])],
  controllers: [OperationsController],
  providers: [OperationsService, OpsStreamListener],
  exports: [OperationsService],
})
export class OperationsModule {}
