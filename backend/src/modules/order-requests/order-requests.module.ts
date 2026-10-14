import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrderRequestsController } from './order-requests.controller';
import { OrderRequestsService } from './order-requests.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CustomerOrderRequest, Company]),
    NotificationsModule,
  ],
  controllers: [OrderRequestsController],
  providers: [OrderRequestsService],
  exports: [OrderRequestsService],
})
export class OrderRequestsModule {}
