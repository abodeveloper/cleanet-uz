import { DriverTripService } from './driver-trip.service';
import { DriverRouteService } from './driver-route.service';
import type { DriverRouteMode } from './trip-rules';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  OrdersListQueryDto,
  OperatorReadyQueryDto,
  WarehouseQueryDto,
  IntakeQueryDto,
} from './dto/orders-list-query.dto';
import { WorkQueueQueryDto } from './dto/work-queue-query.dto';
import { WorkshopLocationsQueryDto } from './dto/workshop-locations-query.dto';
import { DriverTasksQueryDto } from './dto/driver-tasks-query.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  DriverReturnDto,
  AssignDriverDto,
  AssignOnSiteWasherDto,
  AssignDeliveryDriverDto,
  CorrectOrderItemDto,
  CreateOrderDto,
  LookupShortIdDto,
  MeasureAndWashDto,
  PackageItemDto,
  CompleteWashDto,
  PickupItemEvidenceDto,
  RecordPickupItemsDto,
  RewashItemDto,
  SetWashersDto,
  StartOnSiteWorkDto,
  SetPackagersDto,
  StartPackagingDto,
  SplitOrderDto,
  UpdateItemStatusDto,
  UpdateOrderAdminDto,
  SetOrderUrgentDto,
  UpdatePickupOrderTypeDto,
  UpdateLogisticsModeDto,
  UpdateOrderStatusDto,
  RequestStorageDto,
  ReturnToStorageDto,
  ReturnItemsForRewashDto,
  RequestOnSiteRewashDto,
  StartOnSiteRewashWorkDto,
  ConfirmIntakeDto,
  CancelOrderDto,
  CancelOrderItemDto,
  AddItemsAtIntakeDto,
  ReportItemNotArrivedDto,
  MarkItemLostDto,
  ConfirmStorageDto,
  UpdateIntakeLocationDto,
  UpdateOrderServiceLocationDto,
  UpdateStorageDto,
  ReceiveCustomerIntakeDto,
  TripPauseDto,
  TripPauseExtendDto,
  TripReturnDto,
  DriverRouteModeDto,
  DriverRouteOrderDto,
} from './dto/order.dto';
import { CompleteDeliveryDto } from './dto/complete-delivery.dto';
import { OrdersService } from './orders.service';
import { OrderOnSiteService } from './order-on-site.service';
import { OrderQueryService } from './order-query.service';
import { OrderWorkshopService } from './order-workshop.service';
import {
  MoveDeliveryStopDto,
  OrderDeliveryService,
  ReorderDeliveryStopsDto,
} from './order-delivery.service';
import { OrderIntakeService } from './order-intake.service';
import { PaymentsService } from '../payments/payments.service';

@ApiTags('Buyurtmalar')
@ApiBearerAuth()
@Controller('orders')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    // O'qish (ro'yxat/navbat/hisob) alohida servisda.
    private readonly query: OrderQueryService,
    // Sex oqimi (yuvish/qadoqlash/jamoa) alohida servisda.
    private readonly workshop: OrderWorkshopService,
    // Yetkazish va ombor alohida servisda.
    private readonly delivery: OrderDeliveryService,
    // Qabul (olib kelish / sexga topshirish) alohida servisda.
    private readonly intake: OrderIntakeService,
    // Joyida yuvish oqimi alohida servisda — sex oqimidan ajratilgan.
    private readonly onSite: OrderOnSiteService,
    private readonly paymentsService: PaymentsService,
    private readonly trips: DriverTripService,
    private readonly route: DriverRouteService,
  ) { }

  @Get()
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  findAll(@Query() query: OrdersListQueryDto) {
    return this.query.findAll(query);
  }

  @Get('counts')
  @ApiOperation({
    summary: "Ro'yxat ustidagi chiplar uchun sonlar (bosqich / tur / diqqat)",
  })
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  countViews(@Query() query: OrdersListQueryDto) {
    return this.query.countViews(query);
  }

  @Get('tasks/summary')
  @Roles(
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.MANAGER,
    UserRole.ON_SITE_WASHER,
  )
  @ApiOperation({ summary: 'Faol vazifalar soni (dashboard)' })
  getTasksSummary(
    @CurrentUser() user: AuthUser,
    @Query('department') department?: 'wash' | 'pack',
  ) {
    return this.query.getTasksSummary(user, department);
  }

  @Get('operator-ready')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.PACKAGER,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary:
      'Tayyor navbat: reja (admin/menejer/operator) yoki sexdan berish (warehouse_dispatch)',
  })
  findOperatorReady(
    @Query() query: OperatorReadyQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.findOperatorReadyQueue(query, user);
  }

  @Get('operator-ready/counts')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.PACKAGER,
    UserRole.WASHER,
  )
  @ApiOperation({ summary: 'Tayyor / sexdan berish sonlari' })
  getOperatorReadyCounts(@CurrentUser() user: AuthUser) {
    return this.query.getOperatorReadyCounts(user);
  }

  // Shoshilinch sonini hamma rol ko'radi (sidebar badge'i), qolgan sonlar
  // ichkarida ruxsat bo'yicha filtrlanadi.
  @Get('ops-counts')
  @ApiOperation({
    summary: "«Ish jarayoni» menyusi badge'lari — kutayotgan ish sonlari",
  })
  getOpsQueueCounts(@CurrentUser() user: AuthUser) {
    return this.query.getOpsQueueCounts(user);
  }

  @Get('intake')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary:
      'Sexga qabul qilish navbati — PENDING_INTAKE (sozlanadigan rollar)',
  })
  findIntake(@Query() query: IntakeQueryDto, @CurrentUser() user: AuthUser) {
    return this.query.findIntakeQueue(query, user);
  }

  @Get('intake/counts')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Qabul qilish navbati sonlari (badge va tab)' })
  getIntakeCount() {
    return this.query.getIntakeCount();
  }

  @Get('warehouse')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.PACKAGER,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary: 'Ombor (sklad) navbati — kutilmoqda va skladdagilar',
  })
  findWarehouse(
    @Query() query: WarehouseQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.findWarehouseQueue(query, user);
  }

  @Get('warehouse/counts')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.PACKAGER,
    UserRole.WASHER,
  )
  @ApiOperation({ summary: "Ombor: olib berish muddati bo'yicha sonlar" })
  getWarehouseCounts(
    @Query() query: WarehouseQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.getWarehouseCounts(query, user);
  }

  @Get('my-tasks')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary:
      'Haydovchi / joyida yuvuvchi vazifalari (pickup, delivery yoki on_site)',
  })
  findMyTasks(
    @CurrentUser() user: AuthUser,
    @Query() query: DriverTasksQueryDto,
  ) {
    return this.query.findMyDriverTasks(user, query);
  }

  @Get('my-tasks/urgency-counts')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: "Yetkazish navbati: muddat bo'yicha sonlar" })
  getDeliveryUrgencyCounts(
    @CurrentUser() user: AuthUser,
    @Query() query: DriverTasksQueryDto,
  ) {
    return this.query.getDriverDeliveryUrgencyCounts(user, query);
  }

  @Get('items/queue')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Sex navbati (yuvish yoki qadoqlash)' })
  findWorkQueue(
    @CurrentUser() user: AuthUser,
    @Query() query: WorkQueueQueryDto,
  ) {
    return this.query.findWorkQueue(user, query);
  }

  @Get('packaging-racks')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({
    summary: "Qadoqlash javoni to'ri va har joydagi buyumlar soni",
  })
  getPackagingRacks() {
    return this.query.getPackagingRacks();
  }

  @Get('drying-locations')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({
    summary: 'Quritish joylari, tezkor belgilari va bandlik',
  })
  getDryingLocations() {
    return this.query.getDryingLocations();
  }

  @Get('intake-locations')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({
    summary: 'Sexdagi qabul joylari, tezkor belgilari va bandlik',
  })
  getIntakeLocations() {
    return this.query.getIntakeLocations();
  }

  @Get('warehouse-locations')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({ summary: 'Ombor joylari va bandlik' })
  getWarehouseLocations() {
    return this.query.getWarehouseLocations();
  }

  @Get('workshop-locations/counts')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({
    summary: 'Sex joylari bo‘lim sonlari (quritish / javon / sexdagi joy)',
  })
  getWorkshopLocationCounts() {
    return this.query.getWorkshopLocationCounts();
  }

  @Get('workshop-locations')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({
    summary: 'Sex joylaridagi buyumlar (quritish / javon / sexdagi joy)',
  })
  findWorkshopLocations(@Query() query: WorkshopLocationsQueryDto) {
    return this.query.findWorkshopLocations(query);
  }

  @Get('form-data')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  @ApiOperation({ summary: "Buyurtma formasi uchun rol bo'yicha ma'lumotlar" })
  getFormData(@CurrentUser() user: AuthUser) {
    return this.query.getFormData(user);
  }

  @Get('items/:itemId/rewash-history')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({
    summary: 'Buyumning qayta yuvish tarixi (sabab, kim, qachon)',
  })
  getItemRewashHistory(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.getItemRewashHistory(itemId, user);
  }

  @Get('items/:itemId/detail')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: "Buyumning to'liq ma'lumoti va tarixi (admin/menejer)",
  })
  getItemDetail(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.getItemDetail(itemId, user);
  }

  @Get(':id')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  findOne(@Param('id') id: string) {
    return this.query.findOne(id);
  }

  @Delete(':id')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmani o'chirish (faqat kutilayotgan)" })
  remove(@Param('id') id: string) {
    return this.ordersService.remove(id);
  }

  @Post(':id/cancel')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Buyurtmani bekor qilish (sabab majburiy)' })
  cancelOrder(
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.cancelOrder(id, dto, user);
  }

  @Post()
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yangi buyurtma yaratish' })
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser) {
    return this.ordersService.create(dto, user);
  }

  @Patch(':id/status')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateStatus(id, dto, user);
  }

  @Patch(':id/driver')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Olib kelish haydovchisini tayinlash' })
  assignDriver(
    @Param('id') id: string,
    @Body() dto: AssignDriverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.assignDriver(id, dto, user);
  }

  @Patch(':id/on-site-washer')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Joyida yuvuvchini tayinlash / o‘zgartirish' })
  assignOnSiteWasher(
    @Param('id') id: string,
    @Body() dto: AssignOnSiteWasherDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.assignOnSiteWasher(id, dto, user);
  }

  @Patch(':id/delivery-driver')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yetkazish haydovchisini tayinlash' })
  assignDeliveryDriver(
    @Param('id') id: string,
    @Body() dto: AssignDeliveryDriverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.assignDeliveryDriver(id, dto, user);
  }

  @Post(':id/claim')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Olib kelish buyurtmasini olish' })
  claimPickup(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.claimPickup(id, user);
  }

  @Post(':id/release-claim')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Egallashni bekor qilish (xato bosilganda)' })
  releaseClaim(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: DriverReturnDto,
  ) {
    return this.intake.releaseClaim(id, user, dto);
  }

  @Put('driver/pickup-stops')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Olib kelish reysi tartibini saqlash («Menda»dagi buyurtmalar)',
  })
  reorderPickupStops(
    @Body() dto: ReorderDeliveryStopsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.reorderPickupStops(user, dto.orderIds);
  }

  @Post('driver/pickup-stops/optimize')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Biriktirilgan olib kelishlarni yo‘l bo‘yicha optimal tartiblash',
  })
  optimizePickupStops(@CurrentUser() user: AuthUser) {
    return this.intake.optimizePickupStops(user);
  }

  // ── «Bugungi reys» (`DriverRouteService`): olib kelish va yetkazish bitta
  // ro'yxatda, tartibni haydovchi tanlaydi.
  @Get('driver/route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Bugungi reys»: tartib va navbat' })
  driverRoute(@CurrentUser() user: AuthUser) {
    return this.route.get(user);
  }

  @Put('driver/route/mode')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Reys tartibini tanlash — navbat qayta quriladi' })
  setDriverRouteMode(@Body() dto: DriverRouteModeDto, @CurrentUser() user: AuthUser) {
    return this.route.setMode(user, dto.mode as DriverRouteMode);
  }

  @Put('driver/route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Bugungi reys» navbatini saqlash (haydovchi surdi)' })
  reorderDriverRoute(@Body() dto: DriverRouteOrderDto, @CurrentUser() user: AuthUser) {
    return this.route.reorder(user, dto.order);
  }

  @Post('driver/route/optimize')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Bugungi reys» — tanlangan tartib ichida optimal' })
  optimizeDriverRoute(@CurrentUser() user: AuthUser) {
    return this.route.optimize(user);
  }

  @Post('driver/route/plan')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Bugungi reys» taxmini — ekrandagi tartib bo‘yicha' })
  driverRoutePlan(@Body() dto: DriverRouteOrderDto, @CurrentUser() user: AuthUser) {
    return this.route.plan(user, dto.order);
  }

  // ── Haydovchi SAFARI (`DriverTripService`): o'zi boshlanadi, haydovchi
  // faqat to'xtash va sexga qaytishni aytadi.
  @Get('driver/trip')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Haydovchi safari holati: reja / yo‘lda / to‘xtash / sexga qaytish' })
  driverTrip(@CurrentUser() user: AuthUser) {
    return this.trips.current(user);
  }

  @Post('driver/trip/pause')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Safarda to‘xtash — sabab va taxminiy vaqt' })
  pauseTrip(@Body() dto: TripPauseDto, @CurrentUser() user: AuthUser) {
    return this.trips.pause(user, dto.reason, dto.minutes);
  }

  @Post('driver/trip/pause/extend')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'To‘xtashni uzaytirish' })
  extendTripPause(@Body() dto: TripPauseExtendDto, @CurrentUser() user: AuthUser) {
    return this.trips.extendPause(user, dto.minutes);
  }

  @Post('driver/trip/resume')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'To‘xtashdan keyin davom etish' })
  resumeTrip(@CurrentUser() user: AuthUser) {
    return this.trips.resume(user);
  }

  @Post('driver/trip/return')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Mashina to‘ldi — sexga qaytaman»' })
  returnToWorkshop(@Body() dto: TripReturnDto, @CurrentUser() user: AuthUser) {
    return this.trips.startReturn(user, dto.reason ?? null);
  }

  @Post('driver/trip/return/cancel')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Sexga qaytishni bekor qilish' })
  cancelReturnToWorkshop(@CurrentUser() user: AuthUser) {
    return this.trips.cancelReturn(user);
  }

  @Post('driver/pickups/handover-all')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mashinadagi barcha olib kelishlarni sexga topshirish' })
  completePickupAll(@CurrentUser() user: AuthUser) {
    return this.intake.completePickupAll(user);
  }

  @Post('driver/pickup-stops/plan')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Olib kelish reysi taxmini — ekrandagi tartib bo‘yicha yetib borish vaqti va masofa',
  })
  pickupRoutePlan(
    @Body() dto: ReorderDeliveryStopsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.pickupRoutePlan(user, dto.orderIds);
  }

  @Post(':id/pickup-stop/move')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Olib kelish manzilini reysda yuqoriga yoki pastga surish',
  })
  movePickupStop(
    @Param('id') id: string,
    @Body() dto: MoveDeliveryStopDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.movePickupStop(id, user, dto.direction);
  }

  @Put('driver/delivery-stops')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Yetkazish reysi tartibini saqlash (Mashinadagi buyurtmalar)',
  })
  reorderDeliveryStops(
    @Body() dto: ReorderDeliveryStopsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.reorderDeliveryStops(user, dto.orderIds);
  }

  @Post('driver/delivery-stops/optimize')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Mashinadagi yetkazishlarni yo‘l bo‘yicha optimal tartiblash',
  })
  optimizeDeliveryStops(@CurrentUser() user: AuthUser) {
    return this.delivery.optimizeDeliveryStops(user);
  }

  @Post('driver/delivery-stops/plan')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Yetkazish reysi taxmini — ekrandagi tartib bo‘yicha yetib borish vaqti va masofa',
  })
  deliveryRoutePlan(
    @Body() dto: ReorderDeliveryStopsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.deliveryRoutePlan(user, dto.orderIds);
  }

  @Post(':id/delivery-stop/move')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Yetkazish manzilini reysda yuqoriga yoki pastga surish',
  })
  moveDeliveryStop(
    @Param('id') id: string,
    @Body() dto: MoveDeliveryStopDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.moveDeliveryStop(id, user, dto.direction);
  }

  @Post(':id/claim-delivery')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Yetkazish buyurtmasini ochiq navbatdan olish' })
  claimDelivery(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.delivery.claimDelivery(id, user);
  }

  @Post(':id/release-delivery-claim')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Yetkazish egallashini bekor qilish (sexdan olinmaguncha)',
  })
  releaseDeliveryClaim(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: DriverReturnDto,
  ) {
    return this.delivery.releaseDeliveryClaim(id, user, dto);
  }

  @Post(':id/confirm-en-route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: "Yo'lga chiqishni tasdiqlash" })
  confirmEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.confirmEnRoute(id, user);
  }

  @Post(':id/undo-en-route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: '«Yo‘lda»ni bekor qilish (buyum yozilmagan bo‘lsa)',
  })
  undoEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.undoEnRoute(id, user);
  }

  @Post(':id/confirm-in-van')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Gilamlarni mashinaga olish (sexga hali topshirish emas)',
  })
  confirmPickupInVan(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.confirmPickupInVan(id, user);
  }

  @Post(':id/undo-in-van')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mashinadan Yo‘ldaga qaytarish (tahrir/avans)' })
  undoPickupInVan(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.undoPickupInVan(id, user);
  }

  @Post(':id/pickup-items')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mijozdan olingan buyumlarni saqlash (1-qadam)' })
  recordPickupItems(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.recordPickupItems(id, dto, user);
  }

  @Patch(':id/pickup-order-type')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Olib kelishda buyurtma turini o‘zgartirish (standart ↔ tezkor, faqat mijoz uyida)',
  })
  updatePickupOrderType(
    @Param('id') id: string,
    @Body() dto: UpdatePickupOrderTypeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.updatePickupOrderType(id, dto, user);
  }

  @Patch('items/:itemId/pickup-evidence')
  @Roles(
    UserRole.DRIVER,
    UserRole.ON_SITE_WASHER,
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.PACKAGER,
    UserRole.OPERATOR,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary:
      'Buyumga nuqson isbotini biriktirish (haydovchi / joyida / sex qabuli)',
  })
  setPickupItemEvidence(
    @Param('itemId') itemId: string,
    @Body() dto: PickupItemEvidenceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.setPickupItemEvidence(itemId, dto, user);
  }

  @Post(':id/complete-pickup')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Olib kelishni yakunlash (2-qadam)' })
  completePickup(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.completePickup(id, user);
  }

  @Post(':id/complete-pickup/undo')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Sexga topshirishni bekor qilish — qabul hali tasdiqlanmagan (haydovchi)',
  })
  undoCompletePickup(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.intake.undoCompletePickup(id, user);
  }

  @Post(':id/start-delivery')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Yetkazishni boshlash' })
  startDelivery(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.delivery.startDelivery(id, user);
  }

  @Post(':id/undo-delivery-en-route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Yetkazish «yo‘lda»ni bekor qilish (buyumlar hali yetkazilmagan bo‘lsa)',
  })
  undoDeliveryEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.delivery.undoDeliveryEnRoute(id, user);
  }

  @Post(':id/complete-delivery')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: "Yetkazishni yakunlash va mijozdan to'lov qabul qilish",
  })
  async completeDelivery(
    @Param('id') id: string,
    @Body() dto: CompleteDeliveryDto,
    @CurrentUser() user: AuthUser,
  ) {
    if (dto.payment) {
      // Payment collection and delivery completion run in a single transaction
      return this.paymentsService.collectFromCustomer(id, dto.payment, user);
    }
    return this.delivery.completeDelivery(id, user);
  }

  @Post(':id/on-site/claim')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida yuvish buyurtmasini olish' })
  claimOnSite(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.onSite.claimOnSite(id, user);
  }

  @Post(':id/on-site/confirm-en-route')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: "Joyida yuvish: yo'lga chiqish" })
  confirmOnSiteEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.onSite.confirmOnSiteEnRoute(id, user);
  }

  @Post(':id/on-site/release-claim')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida: egallashni bekor (xato bosilganda)' })
  releaseOnSiteClaim(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.onSite.releaseOnSiteClaim(id, user);
  }

  @Post(':id/on-site/undo-en-route')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Joyida: «yo‘lda»ni bekor (ish boshlanmagan bo‘lsa)',
  })
  undoOnSiteEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.onSite.undoOnSiteEnRoute(id, user);
  }

  @Post(':id/on-site/undo-start-work')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Joyida: «yetib keldik»ni bekor (buyum yozilmagan bo‘lsa)',
  })
  undoOnSiteStartWork(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.onSite.undoOnSiteStartWork(id, user);
  }

  @Post(':id/on-site/items')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Joyida: buyumlarni saqlash (ishni boshlashdan oldin)',
  })
  recordOnSiteItems(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.recordOnSiteItems(id, dto, user);
  }

  @Post(':id/on-site/add-items')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Joyida: ish jarayonida yangi buyum qo‘shish',
  })
  addOnSiteItems(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.addOnSiteItems(id, dto, user);
  }

  @Post(':id/on-site/start-work')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida: yetib kelindi (buyum shart emas)' })
  startOnSiteWork(
    @Param('id') id: string,
    @Body() dto: StartOnSiteWorkDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.startOnSiteWork(id, dto, user);
  }

  @Post(':id/on-site/join')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: "Joyida yuvishga qo'shilish so'rovi" })
  joinOnSite(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.onSite.joinOnSite(id, user);
  }

  @Patch(':id/on-site/washers/:workerId/approve')
  @Roles(UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Joyida qo'shilish so'rovini tasdiqlash" })
  approveOnSiteWasher(
    @Param('id') id: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.approveOnSiteWasher(id, workerId, user);
  }

  @Delete(':id/on-site/washers/:workerId')
  @Roles(UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Joyida yuvuvchini olib tashlash / so‘rovni rad etish',
  })
  rejectOnSiteWasher(
    @Param('id') id: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.rejectOnSiteWasher(id, workerId, user);
  }

  @Put(':id/on-site/washers')
  @Roles(UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Joyida faol yuvuvchilar ro‘yxatini belgilash' })
  setOnSiteWashers(
    @Param('id') id: string,
    @Body() dto: SetWashersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.setOnSiteWashers(id, dto.washerIds, user, dto.shares);
  }

  @Post(':id/on-site/complete')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: "Joyida yuvishni yakunlash (ixtiyoriy to'lov bilan)",
  })
  async completeOnSite(
    @Param('id') id: string,
    @Body() dto: CompleteDeliveryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const order = await this.onSite.completeOnSite(id, user);
    if (dto.payment) {
      return this.paymentsService.collectFromCustomer(id, dto.payment, user);
    }
    return order;
  }

  @Post(':id/on-site/request-rewash')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      'Yakunlangan joyida buyurtmani qayta yuvishga ochish (to‘lov olinmaydi)',
  })
  requestOnSiteRewash(
    @Param('id') id: string,
    @Body() dto: RequestOnSiteRewashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.requestOnSiteRewash(id, dto, user);
  }

  @Post(':id/on-site/start-rewash-work')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Joyida qayta yuvish ishini boshlash (buyumlar allaqachon bor)',
  })
  startOnSiteRewashWork(
    @Param('id') id: string,
    @Body() dto: StartOnSiteRewashWorkDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onSite.startOnSiteRewashWork(id, user, dto);
  }

  @Post(':id/customer-dropoff')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      'Eski yo‘l — mijoz olib kelishini qabul (receive-customer-intake ga o‘ting)',
  })
  confirmCustomerDropOff(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.confirmCustomerDropOff(id, dto, user);
  }

  @Post(':id/receive-customer-intake')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary:
      'Mijoz olib kelgan buyumlarni yozish → pending_intake (keyin confirm-intake)',
  })
  receiveCustomerAtIntake(
    @Param('id') id: string,
    @Body() dto: ReceiveCustomerIntakeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.receiveCustomerAtIntake(id, dto, user);
  }

  @Post(':id/workshop-release')
  @Roles(
    UserRole.DRIVER,
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.PACKAGER,
    UserRole.OPERATOR,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary: 'Sexdan berib yuborish — huquqli xodim yoki tayinlangan haydovchi',
  })
  releaseWorkshop(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.workshop.releaseWorkshop(id, user);
  }

  @Post(':id/undo-workshop-dispatch')
  @Roles(
    UserRole.DRIVER,
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.PACKAGER,
    UserRole.OPERATOR,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary:
      'Sexdan berish dualining bir tomonini bekor qilish (to‘liq yopilmaguncha)',
  })
  undoWorkshopDispatch(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.workshop.undoWorkshopDispatch(id, user);
  }

  @Post(':id/customer-collect')
  @RequiresAction(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @ApiOperation({
    summary:
      'Mijoz o‘zi olib ketganini tasdiqlash (ixtiyoriy to‘lov — kassaga topshirish)',
  })
  confirmCustomerCollect(
    @Param('id') id: string,
    @Body() dto: CompleteDeliveryDto = {},
    @CurrentUser() user: AuthUser,
  ) {
    if (dto?.payment) {
      return this.paymentsService.collectAtCounter(id, dto.payment, user);
    }
    return this.delivery.confirmCustomerCollect(id, user);
  }

  @Post(':id/split')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qisman yetkazib berish — sub-buyurtma yaratish' })
  splitOrder(
    @Param('id') id: string,
    @Body() dto: SplitOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.splitOrder(id, dto, user);
  }

  @Post(':id/request-storage')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmani omborga qo'yishni boshlash (operator)" })
  requestStorage(
    @Param('id') id: string,
    @Body() dto: RequestStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.requestStorage(id, dto, user);
  }

  @Post(':id/return-to-storage')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Mijoz qabul qilmadi — omborga qaytarish (haydovchi)',
  })
  returnToStorage(
    @Param('id') id: string,
    @Body() dto: ReturnToStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.returnToStorage(id, dto, user);
  }

  @Post(':id/return-to-storage/undo')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Sexga qaytarishni bekor qilish — sex hali tasdiqlamagan (haydovchi)',
  })
  undoReturnHandover(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.undoReturnHandover(id, user);
  }

  @Post(':id/return-for-rewash')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: "Mijoz ba'zi buyumlarni qayta yuvishga qaytardi (haydovchi)",
  })
  returnItemsForRewash(
    @Param('id') id: string,
    @Body() dto: ReturnItemsForRewashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.returnItemsForRewash(id, dto, user);
  }

  @Post(':id/confirm-intake')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary: 'Sexga qabul qilishni tasdiqlash (rollar sozlamadan)',
  })
  confirmIntake(
    @Param('id') id: string,
    @Body() dto: ConfirmIntakeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.confirmIntake(id, dto, user);
  }

  @Patch(':id/intake-location')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary: "Sexdagi joyni o'zgartirish (buyumlar boshqa joyga ko'chsa)",
  })
  updateIntakeLocation(
    @Param('id') id: string,
    @Body() dto: UpdateIntakeLocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.updateIntakeLocation(id, dto, user);
  }

  @Patch(':id/service-location')
  @Roles(
    UserRole.DRIVER,
    UserRole.ON_SITE_WASHER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({
    summary:
      'Shu buyurtma manzili/nuqtasi (mijoz kartasiga tegmaydi — boshqa joy)',
  })
  updateServiceLocation(
    @Param('id') id: string,
    @Body() dto: UpdateOrderServiceLocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateServiceLocation(id, dto, user);
  }

  @Post(':id/confirm-storage')
  @RequiresAction(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @ApiOperation({
    summary:
      'Skladga joyladim — joyni kiritib tasdiqlash (sozlanadigan rollar)',
  })
  confirmStorage(
    @Param('id') id: string,
    @Body() dto: ConfirmStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.confirmStorage(id, dto, user);
  }

  @Post(':id/update-storage')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN, UserRole.PACKAGER)
  @ApiOperation({ summary: "Ombor ma'lumotini yangilash (joy/sana/sabab)" })
  updateStorage(
    @Param('id') id: string,
    @Body() dto: UpdateStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.updateStorage(id, dto, user);
  }

  @Post('lookup/short-id')
  @Roles(
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: "Qisqa ID bo'yicha buyumni qidirish" })
  lookupShortId(@Body() dto: LookupShortIdDto) {
    return this.query.lookupByShortId(dto.shortId);
  }

  @Patch('items/:itemId/not-arrived')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary:
      'Qabulda: buyum sexga yetib kelmadi (o‘chirilmaydi — haydovchiga xabar ketadi)',
  })
  reportItemNotArrived(
    @Param('itemId') itemId: string,
    @Body() dto: ReportItemNotArrivedDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.reportItemNotArrived(itemId, dto, user);
  }

  @Post(':id/items/at-intake')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary:
      'Qabulda: haydovchi yozganidan ortiqcha buyum chiqdi — ro‘yxatga qo‘shish',
  })
  addItemsAtIntake(
    @Param('id') id: string,
    @Body() dto: AddItemsAtIntakeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.addItemsAtIntake(id, dto, user);
  }

  @Patch('items/:itemId/cancel')
  @RequiresAction(COMPANY_ACTIONS.ORDER_ITEM_REMOVE)
  @ApiOperation({
    summary:
      'Bitta buyumni bekor qilish — tarixda qoladi, hisobdan chiqadi (sozlanadigan rol)',
  })
  cancelOrderItem(
    @Param('itemId') itemId: string,
    @Body() dto: CancelOrderItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.cancelOrderItem(itemId, dto, user);
  }

  @Patch('items/:itemId/lost')
  @RequiresAction(COMPANY_ACTIONS.ORDER_ITEM_REMOVE)
  @ApiOperation({
    summary: 'Buyumni yo‘qolgan deb belgilash (sozlanadigan rol)',
  })
  markItemLost(
    @Param('itemId') itemId: string,
    @Body() dto: MarkItemLostDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.markItemLost(itemId, dto, user);
  }

  /**
   * Sexdan berishda javonda yo‘q — `WAREHOUSE_DISPATCH`.
   * Holat darrov `lost`; tovon/ayb keyin `/losses` da.
   */
  @Patch('items/:itemId/missing-at-dispatch')
  @RequiresAction(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @ApiOperation({
    summary:
      'Sexdan berish/omborda buyum topilmadi — yo‘qolish ishi ochiladi',
  })
  markItemMissingAtDispatch(
    @Param('itemId') itemId: string,
    @Body() dto: MarkItemLostDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.markItemMissingAtDispatch(itemId, dto, user);
  }

  /**
   * «Topildi» — buyumni CHIQARISH emas, oqimga QAYTARISH, shuning uchun
   * ruxsat `ORDER_ITEM_REMOVE` da emas, `LOSS_RESOLVE` da: buyumni
   * izlayotgan odam topilganini o'zi qayd etadi va ish shu bilan yopiladi.
   * Ikkala amalning defaulti bir xil (faqat rahbar), ya'ni sozlanmagan
   * korxonada xatti-harakat o'zgarmaydi.
   */
  @Patch('items/:itemId/found')
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({
    summary: 'Yo‘qolgan buyum topildi — oldingi bosqichiga qaytariladi',
  })
  markItemFound(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.markItemFound(itemId, user);
  }

  @Patch(':id/urgent')
  @RequiresAction(COMPANY_ACTIONS.ORDER_MARK_URGENT)
  @ApiOperation({
    summary:
      'Shoshilinchga olish / shoshilinchdan chiqarish (sozlanadigan rol)',
  })
  setOrderUrgent(
    @Param('id') id: string,
    @Body() dto: SetOrderUrgentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setUrgent(id, dto, user);
  }

  @Patch(':id/admin-details')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Buyurtma ma'lumotlarini tuzatish (operator/admin)",
  })
  updateOrderByAdmin(
    @Param('id') id: string,
    @Body() dto: UpdateOrderAdminDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateOrderByAdmin(id, dto, user);
  }

  @Patch(':id/logistics-mode')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Olib kelish / yetkazish usulini o‘zgartirish (haydovchi ↔ mijoz)',
  })
  updateLogisticsMode(
    @Param('id') id: string,
    @Body() dto: UpdateLogisticsModeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delivery.updateLogisticsMode(id, dto, user);
  }

  @Patch('items/:itemId/correction')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN, UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary:
      "Buyum o'lcham/narxini tuzatish (operator/admin yoki joyida yuvuvchi)",
  })
  correctOrderItem(
    @Param('itemId') itemId: string,
    @Body() dto: CorrectOrderItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.correctOrderItem(itemId, dto, user);
  }

  @Delete('items/:itemId')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmadan buyumni o'chirish (operator/admin)" })
  deleteOrderItem(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.deleteOrderItem(itemId, user);
  }

  @Post(':id/items')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Buyurtmaga qo'shimcha buyum qo'shish (operator/admin)",
  })
  addOrderItems(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.addOrderItems(id, dto, user);
  }

  @Patch('items/:itemId/measure-and-wash')
  @Roles(UserRole.WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "O'lchab yuvishni boshlash" })
  measureAndWash(
    @Param('itemId') itemId: string,
    @Body() dto: MeasureAndWashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.measureAndWash(itemId, dto, user);
  }

  @Patch('items/:itemId/join-wash')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Yuvishga qo'shilish uchun so'rov yuborish" })
  joinWash(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.workshop.joinWash(itemId, user);
  }

  @Patch('items/:itemId/washers/:workerId/approve')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Qo'shilish so'rovini tasdiqlash (asosiy yuvuvchi/admin)",
  })
  approveWasher(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.approveWasher(itemId, workerId, user);
  }

  @Delete('items/:itemId/washers/:workerId')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Yuvuvchini olib tashlash / so'rovni rad etish" })
  rejectWasher(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.rejectWasher(itemId, workerId, user);
  }

  @Put('items/:itemId/washers')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Faol yuvuvchilar ro'yxatini belgilash (tahrirlash)",
  })
  setWashers(
    @Param('itemId') itemId: string,
    @Body() dto: SetWashersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.setWashers(
      itemId,
      dto.washerIds,
      user,
      dto.shares,
      dto.leadWasherId,
    );
  }

  @Patch('items/:itemId/complete-wash')
  @Roles(UserRole.WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  completeWash(
    @Param('itemId') itemId: string,
    @Body() dto: CompleteWashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.completeWash(itemId, dto, user);
  }

  @Post('items/:itemId/undo-wash-start')
  @Roles(UserRole.WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yuvishni bekor qilish (xato boshlash)' })
  undoWashStart(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'wash_start');
  }

  @Post('items/:itemId/undo-wash-complete')
  @Roles(UserRole.WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Yuvildi» belgisini bekor qilish' })
  undoWashComplete(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'wash_complete');
  }

  @Post('items/:itemId/cancel-wash-join')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'O‘z qo‘shilish so‘rovini / a’zoligini bekor qilish',
  })
  cancelWashJoin(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.cancelOwnWashJoin(itemId, user);
  }

  @Patch('items/:itemId/start-packaging')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni boshlash (+ yordamchilar)' })
  startPackaging(
    @Param('itemId') itemId: string,
    @Body() dto: StartPackagingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.startPackaging(itemId, dto, user);
  }

  @Post('items/:itemId/undo-packaging-start')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni bekor qilish (xato boshlash)' })
  undoPackagingStart(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'pack_start');
  }

  @Post('items/:itemId/undo-packaging-complete')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Qadoqlandi» belgisini bekor qilish' })
  undoPackagingComplete(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'pack_complete');
  }

  @Post('items/:itemId/cancel-packaging-join')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'O‘z qadoqlash qo‘shilishini bekor qilish' })
  cancelPackagingJoin(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.cancelOwnPackagingJoin(itemId, user);
  }

  @Patch('items/:itemId/join-packaging')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlashga qo'shilish uchun so'rov yuborish" })
  joinPackaging(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.joinPackaging(itemId, user);
  }

  @Patch('items/:itemId/packagers/:workerId/approve')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlash so'rovini tasdiqlash (asosiy/admin)" })
  approvePackager(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.approvePackager(itemId, workerId, user);
  }

  @Delete('items/:itemId/packagers/:workerId')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlovchini olib tashlash / so'rovni rad etish" })
  rejectPackager(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.rejectPackager(itemId, workerId, user);
  }

  @Put('items/:itemId/packagers')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Faol qadoqlovchilar ro'yxatini belgilash" })
  setPackagers(
    @Param('itemId') itemId: string,
    @Body() dto: SetPackagersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.setPackagers(
      itemId,
      dto.packagerIds,
      user,
      dto.shares,
    );
  }

  @Patch('items/:itemId/complete-packaging')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni yakunlash' })
  completePackaging(
    @Param('itemId') itemId: string,
    @Body() dto: PackageItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.completePackaging(itemId, dto, user);
  }

  @Post('items/:itemId/rewash')
  @Roles(UserRole.PACKAGER, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  rewashItem(
    @Param('itemId') itemId: string,
    @Body() dto: RewashItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.rewashItem(itemId, dto, user);
  }

  @Patch('items/:itemId/status')
  @Roles(
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
  )
  updateItemStatus(
    @Param('itemId') itemId: string,
    @Body() dto: UpdateItemStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.updateItemStatus(itemId, dto, user);
  }

  @Post('items/short-id/status')
  @Roles(
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: 'Qisqa ID orqali buyum holatini yangilash' })
  updateByShortId(
    @Body() body: LookupShortIdDto & UpdateItemStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    const { shortId, ...dto } = body;
    return this.workshop.lookupAndUpdateByShortId(shortId, dto, user);
  }
}
