import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import { User } from '../../entities/user.entity';
import { VehicleLocationPoint } from '../../entities/vehicle-location-point.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleEvent } from '../../entities/vehicle-event.entity';
import { VehicleTracker } from '../../entities/vehicle-tracker.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { OrdersModule } from '../orders/orders.module';
import { DriverTrackingController } from './driver-tracking.controller';
import { DriverTrackingScheduler } from './driver-tracking.scheduler';
import { DriverTrackingService } from './driver-tracking.service';
import { VehiclesController, VehicleTrackingWebhookController } from './vehicle-tracking.controller';
import { VehicleTrackingService } from './vehicle-tracking.service';

@Module({
  imports: [TypeOrmModule.forFeature([DriverLocationPoint, User, Vehicle, VehicleLocationPoint, VehicleAssignment, VehicleTracker, VehicleEvent]), OrdersModule],
  controllers: [DriverTrackingController, VehiclesController, VehicleTrackingWebhookController],
  providers: [DriverTrackingService, VehicleTrackingService, DriverTrackingScheduler],
})
export class DriverTrackingModule {}
