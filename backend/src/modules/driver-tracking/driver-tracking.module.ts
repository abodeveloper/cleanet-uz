import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import { User } from '../../entities/user.entity';
import { VehicleLocationPoint } from '../../entities/vehicle-location-point.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleDayStat } from '../../entities/vehicle-day-stat.entity';
import { OrderVisit } from '../../entities/order-visit.entity';
import { VehicleEngineCommand } from '../../entities/vehicle-engine-command.entity';
import { VehicleEvent } from '../../entities/vehicle-event.entity';
import { VehicleTracker } from '../../entities/vehicle-tracker.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { VehicleZoneState } from '../../entities/vehicle-zone-state.entity';
import { VehicleZone } from '../../entities/vehicle-zone.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrdersModule } from '../orders/orders.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { DriverTrackingController } from './driver-tracking.controller';
import { DriverTrackingScheduler } from './driver-tracking.scheduler';
import { DriverTrackingService } from './driver-tracking.service';
import { VehiclesController, VehicleTrackingWebhookController } from './vehicle-tracking.controller';
import { OrderVisitService } from './order-visit.service';
import { TraccarCommandClient } from './traccar-command.client';
import { VehicleEngineService } from './vehicle-engine.service';
import { VehicleNotifier } from './vehicle-notifier.service';
import { VehicleReportService } from './vehicle-report.service';
import { VehicleTrackingService } from './vehicle-tracking.service';
import { VehicleZoneService } from './vehicle-zone.service';
import { VehicleAssignmentService } from './vehicle-assignment.service';
import { GeoPlaceService } from './geo-place.service';
import { GeocodeService } from './geocode.service';
import { GeoController } from './geo.controller';
import { RoutingService } from './routing.service';
import { GeoPlace } from '../../entities/geo-place.entity';
import { GeoSearchCache } from '../../entities/geo-search-cache.entity';
import { VehicleHandoverRequest } from '../../entities/vehicle-handover-request.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DriverLocationPoint, User, Vehicle, VehicleLocationPoint, VehicleAssignment, VehicleTracker, VehicleEvent, NotificationReminder, Company, VehicleDayStat, VehicleEngineCommand, OrderVisit, VehicleZone, VehicleZoneState, VehicleHandoverRequest, GeoPlace, GeoSearchCache]), OrdersModule, NotificationsModule, PlatformSettingsModule],
  controllers: [DriverTrackingController, VehiclesController, VehicleTrackingWebhookController, GeoController],
  providers: [DriverTrackingService, VehicleTrackingService, VehicleNotifier, VehicleReportService, DriverTrackingScheduler, TraccarCommandClient, VehicleEngineService, OrderVisitService, VehicleZoneService, VehicleAssignmentService, GeoPlaceService, GeocodeService, RoutingService],
  exports: [DriverTrackingService, VehicleTrackingService, VehicleAssignmentService, GeoPlaceService, GeocodeService],
})
export class DriverTrackingModule {}
