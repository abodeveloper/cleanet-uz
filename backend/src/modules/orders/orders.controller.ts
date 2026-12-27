import { ApplyPromoCodeDto } from '../promotions/dto/promotions.dto';
import { OrderLabelService } from './order-label.service';
import { OrderContractService } from './order-contract.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { contractImageUpload } from './contract-upload';
import { DriverTripService } from './driver-trip.service';
import { DriverRouteService } from './driver-route.service';
import type { DriverRouteMode } from './trip-rules';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  OnePerRequest,
  SerialId,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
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
  VisitFailedDto,
  DriverRescheduleDto,
  AssignDriverDto,
  AssignOnSiteWasherDto,
  AssignDeliveryDriverDto,
  CorrectOrderItemDto,
  CreateOrderDto,
  LookupShortIdDto,
  MeasureAndWashDto,
  PackageItemDto,
  CompleteWashDto,
  SetDryingPlaceDto,
  SetItemPlaceDto,
  SetDryingTimeDto,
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
  DriverVanFullDto,
  DriverRouteOrderDto,
  LabelProofDto,
  LabelProofCheckDto,
  LabelProofUndoDto,
  LabelScanDto,
  ReissueLabelDto,
  SkipLabelsDto,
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
import { ManagerGate } from '../../common/decorators/requires-action.decorator';

@ApiTags('Buyurtmalar')
@ApiBearerAuth()
@Controller('orders')
@UseGuards(RolesGuard, ActionPermissionGuard)
@UseInterceptors(SerialWritesInterceptor)
@SerialId('order')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly labels: OrderLabelService,
    private readonly contracts: OrderContractService,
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
  findAll(
    @Query() query: OrdersListQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.findAll(query, query.mine ? user.userId : undefined);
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
  countViews(
    @Query() query: OrdersListQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.query.countViews(query, query.mine ? user.userId : undefined);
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
      'Tayyor navbat: reja (admin/menejer/operator) yoki tsexdan berish (warehouse_dispatch)',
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
  @ApiOperation({ summary: 'Tayyor / tsexdan berish sonlari' })
  getOperatorReadyCounts(@CurrentUser() user: AuthUser) {
    return this.query.getOperatorReadyCounts(user);
  }

  @Get('my-attention')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: '«Siz ochgan buyurtmalar» — kechikkani, shikoyat, vaqti kelishilmagani',
  })
  myAttention(@CurrentUser() user: AuthUser) {
    return this.query.myOrdersAttention(user);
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
      'Tsexga qabul qilish navbati — PENDING_INTAKE (sozlanadigan rollar)',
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
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: 'Tsex navbati (yuvish yoki qadoqlash)' })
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
  getPackagingRacks(@Query('areaId') areaId?: string) {
    return this.query.getPackagingRacks(areaId);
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
  getDryingLocations(@Query('areaId') areaId?: string) {
    return this.query.getDryingLocations(areaId);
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
    summary: 'Tsexdagi qabul joylari, tezkor belgilari va bandlik',
  })
  getIntakeLocations(@Query('areaId') areaId?: string) {
    return this.query.getIntakeLocations(areaId);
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
    summary: 'Tsex joylari bo‘lim sonlari (quritish / javon / tsexdagi joy)',
  })
  getWorkshopLocationCounts(@Query('washLine') washLine?: string) {
    return this.query.getWorkshopLocationCounts(washLine);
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
    summary: 'Tsex joylaridagi buyumlar (quritish / javon / tsexdagi joy)',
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDER_CANCEL)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmani o'chirish (faqat kutilayotgan)" })
  remove(@Param('id') id: string) {
    return this.ordersService.remove(id);
  }

  @Post(':id/cancel')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDER_CANCEL)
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
  @OnePerRequest()

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yangi buyurtma yaratish' })
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser) {
    return this.ordersService.create(dto, user);
  }

  @Patch(':id/status')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @Post('driver/route/van-full')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Mashina to‘ldi» — tsexda qolganlari keyingi safarga' })
  setDriverVanFull(@Body() dto: DriverVanFullDto, @CurrentUser() user: AuthUser) {
    return this.route.setVanFull(user, dto.full, dto.skip ?? false);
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
  @ApiOperation({ summary: 'Haydovchi safari holati: reja / yo‘lda / to‘xtash / tsexga qaytish' })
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
  @ApiOperation({ summary: '«Mashina to‘ldi — tsexga qaytaman»' })
  async returnToWorkshop(@Body() dto: TripReturnDto, @CurrentUser() user: AuthUser) {
    const trip = await this.trips.startReturn(user, dto.reason ?? null);
    // «Mashina to‘ldi» — olinmagan tizim bergan olib kelishlar navbatga.
    if (dto.reason === 'full') await this.intake.releaseAutoPickupsAhead(user);
    return trip;
  }

  @Post('driver/trip/return/cancel')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Tsexga qaytishni bekor qilish' })
  cancelReturnToWorkshop(@CurrentUser() user: AuthUser) {
    return this.trips.cancelReturn(user);
  }

  @Post('driver/pickups/handover-all')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mashinadagi barcha olib kelishlarni tsexga topshirish' })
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
    summary: 'Yetkazish egallashini bekor qilish (tsexdan olinmaguncha)',
  })
  releaseDeliveryClaim(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: DriverReturnDto,
  ) {
    return this.delivery.releaseDeliveryClaim(id, user, dto);
  }

  @Post(':id/visit-failed')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mijoz topilmadi — ish operator qo‘ng‘irog‘iga ketadi' })
  failPickupVisit(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: VisitFailedDto,
  ) {
    return this.intake.failPickupVisit(id, user, dto);
  }

  @Post(':id/driver-reschedule')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Haydovchi mijoz bilan yangi vaqt kelishadi (biriktirish saqlanadi)',
  })
  driverReschedule(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: DriverRescheduleDto,
  ) {
    const body = {
      scheduledAt: dto.scheduledAt,
      windowEnd: dto.windowEnd,
      windowKind: dto.windowKind,
      note: dto.note,
    };
    return dto.leg === 'pickup'
      ? this.intake.rescheduleByDriver(id, user, body)
      : this.delivery.rescheduleByDriver(id, user, body);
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
    summary: 'Gilamlarni mashinaga olish (tsexga hali topshirish emas)',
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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
      'Buyumga nuqson isbotini biriktirish (haydovchi / joyida / tsex qabuli)',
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
      'Tsexga topshirishni bekor qilish — qabul hali tasdiqlanmagan (haydovchi)',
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
      return this.delivery.collectOnDelivery(id, dto.payment, user);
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
    return this.onSite.completeOnSite(id, user, dto.payment);
  }

  @Post(':id/on-site/request-rewash')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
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

  @ManagerGate(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @Roles(
    UserRole.DRIVER,
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.PACKAGER,
    UserRole.OPERATOR,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary: 'Tsexdan berib yuborish — huquqli xodim yoki tayinlangan haydovchi',
  })
  releaseWorkshop(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.workshop.releaseWorkshop(id, user);
  }

  @Post(':id/undo-workshop-dispatch')

  @ManagerGate(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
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
      'Tsexdan berish dualining bir tomonini bekor qilish (to‘liq yopilmaguncha)',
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
      return this.delivery.collectAtCounter(id, dto.payment, user);
    }
    return this.delivery.confirmCustomerCollect(id, user);
  }

  @Post(':id/split')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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
      'Tsexga qaytarishni bekor qilish — tsex hali tasdiqlamagan (haydovchi)',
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
    summary: 'Tsexga qabul qilishni tasdiqlash (rollar sozlamadan)',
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
    summary: "Tsexdagi joyni o'zgartirish (buyumlar boshqa joyga ko'chsa)",
  })
  updateIntakeLocation(
    @Param('id') id: string,
    @Body() dto: UpdateIntakeLocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.intake.updateIntakeLocation(id, dto, user);
  }

  @Patch(':id/service-location')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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
      'Qabulda: buyum tsexga yetib kelmadi (o‘chirilmaydi — haydovchiga xabar ketadi)',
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
      'Tsexdan berish/omborda buyum topilmadi — yo‘qolish ishi ochiladi',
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
  @Get(':id/labels')
  @ApiOperation({ summary: 'Yorliq holati (qabul kartasi uchun, kodsiz)' })
  labelChecklist(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labels.checklist(id, user);
  }

  @Post(':id/labels/print')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Yorlig‘i yo‘q gilamlarga yorliq chop etish' })
  printLabels(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labels.print(id, user);
  }

  @Post(':id/labels/intake-scan')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Tsexga qabulda gilamni skanerlash' })
  intakeScanLabel(
    @Param('id') id: string,
    @Body() dto: LabelScanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.intakeScan(id, dto.code, dto.method, user);
  }

  @Post(':id/labels/intake-check')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Tsexga qabul: kod kimniki (yozmaydi)' })
  intakeCheckLabel(
    @Param('id') id: string,
    @Body() dto: LabelScanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.intakeCheck(id, dto.code, user);
  }

  @Post(':id/labels/intake-mismatch')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Tsexga qabul: yorliq qo‘ldagi gilamga mos emas' })
  intakeMismatchLabel(
    @Param('id') id: string,
    @Body() dto: LabelScanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.intakeMismatch(id, dto.code, user);
  }

  @Post(':id/labels/pickup-scan')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Haydovchi: yorliqni yopishtirib skanerlash' })
  pickupScanLabel(
    @Param('id') id: string,
    @Body() dto: LabelScanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.pickupScan(id, dto.code, dto.method, user);
  }

  @Post(':id/labels/skip')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Haydovchi: printer ishlamadi, yorliq tsexda chiqadi' })
  skipPickupLabels(
    @Param('id') id: string,
    @Body() dto: SkipLabelsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.skipPickupLabels(id, dto.reason, user);
  }

  @Get(':id/contract')
  @ApiOperation({ summary: 'Olib ketishdagi shartnoma: rasmlar ro‘yxati va holati' })
  contractSummary(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.contracts.summary(id, user);
  }

  @Post(':id/contract')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @ApiOperation({ summary: 'Imzolangan shartnoma rasmini biriktirish' })
  @UseInterceptors(FileInterceptor('photo', contractImageUpload(memoryStorage())))
  addContractPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() photo: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contracts.add(id, photo?.buffer, user);
  }

  /** Rasm fayl manzili EMAS — token bilan, keshlanmaydi (imzo — shaxsiy hujjat). */
  @Get(':id/contract/:photoId')
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Shartnoma rasmi' })
  async contractPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return new StreamableFile(await this.contracts.photo(id, photoId, user));
  }

  @Delete(':id/contract/:photoId')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @ApiOperation({ summary: 'Shartnoma rasmini olib tashlash' })
  removeContractPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contracts.remove(id, photoId, user);
  }

  @Post(':id/contract/skip')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @ApiOperation({ summary: 'Mijoz shartnomani imzolamadi — sababi bilan' })
  skipContract(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SkipLabelsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contracts.skip(id, dto.reason, user);
  }

  @Get(':id/labels/order-summary')
  @ApiOperation({ summary: 'Buyurtma yorlig‘i: jami, chegirma, to‘langan, qoldiq' })
  orderSummaryLabel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labels.orderSummary(id, user);
  }

  @Post(':id/labels/proof')

  @ManagerGate(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @ApiOperation({ summary: 'Bosqich isboti: amal oldidan yorliqni skanerlash' })
  labelProof(
    @Param('id') id: string,
    @Body() dto: LabelProofDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.proof(id, dto, user);
  }

  @Post(':id/labels/proof-check')

  @ManagerGate(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @ApiOperation({ summary: 'Bosqich skaneri: kod kimniki (yozmaydi)' })
  labelProofCheck(
    @Param('id') id: string,
    @Body() dto: LabelProofCheckDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.proofCheck(id, dto, user);
  }

  @Post(':id/labels/proof/undo')

  @ManagerGate(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)
  @ApiOperation({ summary: 'Bosqich skaneri: noto‘g‘ri skanerni bekor qilish' })
  labelProofUndo(
    @Param('id') id: string,
    @Body() dto: LabelProofUndoDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.proofUndo(id, dto, user);
  }

  @Post('labels/lookup')
  @ApiOperation({ summary: 'Yorliq kodi bo‘yicha gilamni topish' })
  lookupLabel(@Body() dto: LabelScanDto, @CurrentUser() user: AuthUser) {
    return this.labels.lookup(dto.code, dto.method, user);
  }

  @Post('items/:itemId/label/final')

  @ManagerGate(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Qadoqqa yakuniy yorliq (narx, summa, 5/6)' })
  finalLabel(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.labels.finalLabel(itemId, user);
  }

  /** Ruxsat holatga bog'liq, shuning uchun servisda (`reissue`). */
  @Post('items/:itemId/label/reissue')
  @ManagerGate(COMPANY_ACTIONS.ITEM_LABEL_REISSUE)
  @ApiOperation({ summary: 'Yorliqni qayta chop etish (eski kod o‘ladi)' })
  reissueLabel(
    @Param('itemId') itemId: string,
    @Body() dto: ReissueLabelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.labels.reissue(itemId, dto.reason, user);
  }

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

  /**
   * Promokod qo'shish — buyurtmani tahrirlash ruxsati bilan bir xil (menejer
   * `MANAGER_ORDERS` bilan). Aksiyani YARATISH alohida huquq
   * (`PROMOTIONS_MANAGE`, `promotions.controller.ts`).
   */
  @Post(':id/promo')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Buyurtmaga promokod qo‘shish' })
  applyPromoCode(
    @Param('id') id: string,
    @Body() dto: ApplyPromoCodeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.applyPromoCode(id, dto.code, user);
  }

  @Delete(':id/promo')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Buyurtmadan aksiyani olib tashlash' })
  removePromo(
    @Param('id') id: string,
    @Query('promotionId', new ParseUUIDPipe({ optional: true }))
    promotionId: string | undefined,
    @CurrentUser() user: AuthUser,
    @Query('giftId', new ParseUUIDPipe({ optional: true }))
    giftId?: string,
  ) {
    return this.ordersService.removePromo(id, user, promotionId, giftId);
  }

  @Patch(':id/admin-details')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDER_CANCEL)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmadan buyumni o'chirish (operator/admin)" })
  deleteOrderItem(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.deleteOrderItem(itemId, user);
  }

  @Post(':id/items')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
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

  // Yuvuvchi va qadoqlovchi ikkalasida ham ochiq: qaysi ishi borligini
  // `actAsWorkshop` xodimning o'z sozlamasidan tekshiradi.
  @Patch('items/:itemId/measure-and-wash')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "O'lchab yuvishni boshlash" })
  measureAndWash(
    @Param('itemId') itemId: string,
    @Body() dto: MeasureAndWashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.measureAndWash(itemId, dto, user);
  }

  @Patch('items/:itemId/join-wash')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: "Yuvishga qo'shilish uchun so'rov yuborish" })
  joinWash(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.workshop.joinWash(itemId, user);
  }

  @Patch('items/:itemId/washers/:workerId/approve')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.COMPANY_ADMIN,
  )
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
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: "Yuvuvchini olib tashlash / so'rovni rad etish" })
  rejectWasher(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.rejectWasher(itemId, workerId, user);
  }

  @Put('items/:itemId/washers')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.COMPANY_ADMIN,
  )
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
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  completeWash(
    @Param('itemId') itemId: string,
    @Body() dto: CompleteWashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.completeWash(itemId, dto, user);
  }

  @Patch('items/:itemId/drying-time')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Shu buyum hozirdan yana qancha quriydi' })
  setDryingTime(
    @Param('itemId') itemId: string,
    @Body() dto: SetDryingTimeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.setDryingTime(itemId, dto, user);
  }

  @Patch('items/:itemId/drying-place')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Quriyotgan buyum joyini yozish yoki ko‘chirish' })
  setDryingPlace(
    @Param('itemId') itemId: string,
    @Body() dto: SetDryingPlaceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.setDryingPlace(itemId, dto, user);
  }

  @Patch('items/:itemId/place')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Buyum joyini yozish: qabul, quritish yoki javon' })
  setItemPlace(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: SetItemPlaceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.setItemPlace(itemId, dto, user);
  }

  @Post('items/:itemId/undo-wash-start')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yuvishni bekor qilish (xato boshlash)' })
  undoWashStart(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'wash_start');
  }

  @Post('items/:itemId/undo-wash-complete')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Yuvildi» belgisini bekor qilish' })
  undoWashComplete(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'wash_complete');
  }

  @Post('items/:itemId/cancel-wash-join')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.COMPANY_ADMIN,
  )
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
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni boshlash (+ yordamchilar)' })
  startPackaging(
    @Param('itemId') itemId: string,
    @Body() dto: StartPackagingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.startPackaging(itemId, dto, user);
  }

  @Post('items/:itemId/undo-packaging-start')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni bekor qilish (xato boshlash)' })
  undoPackagingStart(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'pack_start');
  }

  @Post('items/:itemId/undo-packaging-complete')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Qadoqlandi» belgisini bekor qilish' })
  undoPackagingComplete(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.undoItemAction(itemId, user, 'pack_complete');
  }

  @Post('items/:itemId/cancel-packaging-join')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'O‘z qadoqlash qo‘shilishini bekor qilish' })
  cancelPackagingJoin(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.cancelOwnPackagingJoin(itemId, user);
  }

  @Patch('items/:itemId/join-packaging')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlashga qo'shilish uchun so'rov yuborish" })
  joinPackaging(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.joinPackaging(itemId, user);
  }

  @Patch('items/:itemId/packagers/:workerId/approve')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlash so'rovini tasdiqlash (asosiy/admin)" })
  approvePackager(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.approvePackager(itemId, workerId, user);
  }

  @Delete('items/:itemId/packagers/:workerId')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlovchini olib tashlash / so'rovni rad etish" })
  rejectPackager(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.rejectPackager(itemId, workerId, user);
  }

  @Put('items/:itemId/packagers')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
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
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni yakunlash' })
  completePackaging(
    @Param('itemId') itemId: string,
    @Body() dto: PackageItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workshop.completePackaging(itemId, dto, user);
  }

  @Post('items/:itemId/rewash')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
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
