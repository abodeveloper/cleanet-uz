import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import { User } from '../../entities/user.entity';
import { OrdersModule } from '../orders/orders.module';
import { DriverTrackingController } from './driver-tracking.controller';
import { DriverTrackingScheduler } from './driver-tracking.scheduler';
import { DriverTrackingService } from './driver-tracking.service';

@Module({
  imports: [TypeOrmModule.forFeature([DriverLocationPoint, User]), OrdersModule],
  controllers: [DriverTrackingController],
  providers: [DriverTrackingService, DriverTrackingScheduler],
})
export class DriverTrackingModule {}
