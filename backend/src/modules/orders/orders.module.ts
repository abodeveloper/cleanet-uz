import { PromotionsModule } from '../promotions/promotions.module';
import { Company } from '../../entities/company.entity';
import { OrderLabelService } from './order-label.service';
import { ItemLabelEvent } from '../../entities/item-label-event.entity';
import { OrderContractPhoto } from '../../entities/order-contract-photo.entity';
import { OrderContractService } from './order-contract.service';
import { DriverTrip } from '../../entities/driver-trip.entity';
import { DriverTripPause } from '../../entities/driver-trip-pause.entity';
import { DriverTripService } from './driver-trip.service';
import { DriverRouteService } from './driver-route.service';
import { AttendanceModule } from '../attendance/attendance.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer } from '../../entities/customer.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Order } from '../../entities/order.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderSupportService } from './order-support.service';
import { OrderOnSiteService } from './order-on-site.service';
import { OrderQueryService } from './order-query.service';
import { OrderWorkshopService } from './order-workshop.service';
import { OrderDeliveryService } from './order-delivery.service';
import { OrderIntakeService } from './order-intake.service';
import { OrderStopRouteService } from './order-stop-route.service';
import { PaymentsModule } from '../payments/payments.module';
import { PayrollModule } from '../payroll/payroll.module';
import { LossesModule } from '../losses/losses.module';
import { CompanyRahmatModule } from '../rahmat/company-rahmat.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { ItemWorksController } from './item-works.controller';
import { ItemWorksService } from './item-works.service';
import { WorkshopLinesService } from './workshop-lines.service';
import { WorkshopTodayService } from './workshop-today.service';
import { RoutingService } from '../driver-tracking/routing.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      OrderItemWasher,
      OrderItemPackager,
      OrderItemWorkLog,
      OrderItemWork,
      ItemLabelEvent,
      OrderContractPhoto,
      Company,
      Customer,
      Service,
      User,
      OrderActivityLog,
      EventOutbox,
      DriverTrip,
      DriverTripPause,
    ]),
    PaymentsModule,
    PayrollModule,
    PromotionsModule,
    // «Kelmasdan ish boshlab bo'lmaydi» — davomat sozlamasi.
    AttendanceModule,
    // Yo'qotish ISHI buyum yo'qolgan joyda ochiladi — shuning uchun
    // buyurtma sohalari yo'qotish modulini biladi, teskarisi emas.
    LossesModule,
    CompanyRahmatModule,
  ],
  controllers: [OrdersController, ItemWorksController],
  providers: [
    OrderContractService,
    OrderLabelService,
    ItemWorksService,
    WorkshopLinesService,
    WorkshopTodayService,
    OrdersService,
    DriverTripService,
    DriverRouteService,
    OrderSupportService,
    OrderOnSiteService,
    OrderQueryService,
    OrderWorkshopService,
    OrderDeliveryService,
    OrderIntakeService,
    OrderStopRouteService,
    OrderActivityLogService,
    // DriverTrackingModule emas — tsikl bo‘lmasin (u OrdersModule ni import qiladi).
    RoutingService,
  ],
  exports: [
    OrdersService,
    DriverRouteService,
    DriverTripService,
    OrderStopRouteService,
    OrderOnSiteService,
    OrderQueryService,
    OrderWorkshopService,
    OrderDeliveryService,
    OrderIntakeService,
    OrderActivityLogService,
    OrderLabelService,
    OrderSupportService,
  ],
})
export class OrdersModule {}
