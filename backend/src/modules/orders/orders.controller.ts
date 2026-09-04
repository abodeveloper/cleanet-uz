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
  UpdateLogisticsModeDto,
  UpdateOrderStatusDto,
  RequestStorageDto,
  ReturnToStorageDto,
  ReturnItemsForRewashDto,
  RequestOnSiteRewashDto,
  StartOnSiteRewashWorkDto,
  ConfirmIntakeDto,
  CancelOrderDto,
  ConfirmStorageDto,
  UpdateIntakeLocationDto,
  UpdateStorageDto,
} from './dto/order.dto';
import { CompleteDeliveryDto } from './dto/complete-delivery.dto';
import { OrdersService } from './orders.service';
import { PaymentsService } from '../payments/payments.service';

@ApiTags('Buyurtmalar')
@ApiBearerAuth()
@Controller('orders')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Get()
  @Roles(
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  findAll(@Query() query: OrdersListQueryDto) {
    return this.ordersService.findAll(query);
  }

  @Get('tasks/summary')
  @Roles(
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  @ApiOperation({ summary: 'Faol vazifalar soni (dashboard)' })
  getTasksSummary(@CurrentUser() user: AuthUser) {
    return this.ordersService.getTasksSummary(user);
  }

  @Get('operator-ready')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN, UserRole.PACKAGER)
  @ApiOperation({ summary: 'Qadoqlangan — yetkazishni rejalashtirish navbati' })
  findOperatorReady(@Query() query: OperatorReadyQueryDto) {
    return this.ordersService.findOperatorReadyQueue(query);
  }

  @Get('operator-ready/counts')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN, UserRole.PACKAGER)
  @ApiOperation({ summary: 'Tayyor buyurtmalar: tab va muddat sonlari' })
  getOperatorReadyCounts() {
    return this.ordersService.getOperatorReadyCounts();
  }

  // Shoshilinch sonini hamma rol ko'radi (sidebar badge'i), qolgan sonlar
  // ichkarida ruxsat bo'yicha filtrlanadi.
  @Get('ops-counts')
  @ApiOperation({
    summary: "«Ish jarayoni» menyusi badge'lari — kutayotgan ish sonlari",
  })
  getOpsQueueCounts(@CurrentUser() user: AuthUser) {
    return this.ordersService.getOpsQueueCounts(user);
  }

  @Get('intake')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({
    summary: 'Sexga qabul qilish navbati — PENDING_INTAKE (sozlanadigan rollar)',
  })
  findIntake(@Query() query: IntakeQueryDto) {
    return this.ordersService.findIntakeQueue(query);
  }

  @Get('intake/counts')
  @RequiresAction(COMPANY_ACTIONS.INTAKE_CONFIRM)
  @ApiOperation({ summary: 'Qabul qilish navbati sonlari (badge va tab)' })
  getIntakeCount() {
    return this.ordersService.getIntakeCount();
  }

  @Get('warehouse')
  @Roles(
    UserRole.OPERATOR,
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
    return this.ordersService.findWarehouseQueue(query, user);
  }

  @Get('warehouse/counts')
  @Roles(
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
    UserRole.PACKAGER,
    UserRole.WASHER,
  )
  @ApiOperation({ summary: "Ombor: olib berish muddati bo'yicha sonlar" })
  getWarehouseCounts(
    @Query() query: WarehouseQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.getWarehouseCounts(query, user);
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
    return this.ordersService.findMyDriverTasks(user, query);
  }

  @Get('my-tasks/urgency-counts')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: "Yetkazish navbati: muddat bo'yicha sonlar" })
  getDeliveryUrgencyCounts(
    @CurrentUser() user: AuthUser,
    @Query() query: DriverTasksQueryDto,
  ) {
    return this.ordersService.getDriverDeliveryUrgencyCounts(user, query);
  }

  @Get('items/queue')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  @ApiOperation({ summary: 'Sex navbati (yuvish yoki qadoqlash)' })
  findWorkQueue(
    @CurrentUser() user: AuthUser,
    @Query() query: WorkQueueQueryDto,
  ) {
    return this.ordersService.findWorkQueue(user, query);
  }

  @Get('form-data')
  @Roles(
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  @ApiOperation({ summary: "Buyurtma formasi uchun rol bo'yicha ma'lumotlar" })
  getFormData(@CurrentUser() user: AuthUser) {
    return this.ordersService.getFormData(user);
  }

  @Get('items/:itemId/rewash-history')
  @Roles(
    UserRole.OPERATOR,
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
    return this.ordersService.getItemRewashHistory(itemId, user);
  }

  @Get('items/:itemId/detail')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Buyumning to'liq ma'lumoti va tarixi (faqat admin)",
  })
  getItemDetail(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.getItemDetail(itemId, user);
  }

  @Get(':id')
  @Roles(
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  findOne(@Param('id') id: string) {
    return this.ordersService.findOne(id);
  }

  @Delete(':id')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmani o'chirish (faqat kutilayotgan)" })
  remove(@Param('id') id: string) {
    return this.ordersService.remove(id);
  }

  @Post(':id/cancel')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Buyurtmani bekor qilish (sabab majburiy)' })
  cancelOrder(
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.cancelOrder(id, dto, user);
  }

  @Post()
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yangi buyurtma yaratish' })
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser) {
    return this.ordersService.create(dto, user);
  }

  @Patch(':id/status')
  @Roles(
    UserRole.OPERATOR,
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
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Olib kelish haydovchisini tayinlash' })
  assignDriver(
    @Param('id') id: string,
    @Body() dto: AssignDriverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.assignDriver(id, dto, user);
  }

  @Patch(':id/on-site-washer')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Joyida yuvuvchini tayinlash / o‘zgartirish' })
  assignOnSiteWasher(
    @Param('id') id: string,
    @Body() dto: AssignOnSiteWasherDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.assignOnSiteWasher(id, dto, user);
  }

  @Patch(':id/delivery-driver')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yetkazish haydovchisini tayinlash' })
  assignDeliveryDriver(
    @Param('id') id: string,
    @Body() dto: AssignDeliveryDriverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.assignDeliveryDriver(id, dto, user);
  }

  @Post(':id/claim')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Olib kelish buyurtmasini olish' })
  claimPickup(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.claimPickup(id, user);
  }

  @Post(':id/release-claim')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Egallashni bekor qilish (xato bosilganda)' })
  releaseClaim(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.releaseClaim(id, user);
  }

  @Post(':id/confirm-en-route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: "Yo'lga chiqishni tasdiqlash" })
  confirmEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.confirmEnRoute(id, user);
  }

  @Post(':id/undo-en-route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Yo‘lda»ni bekor qilish (buyum yozilmagan bo‘lsa)' })
  undoEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.undoEnRoute(id, user);
  }

  @Post(':id/confirm-in-van')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Gilamlarni mashinaga olish (sexga hali topshirish emas)' })
  confirmPickupInVan(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.confirmPickupInVan(id, user);
  }

  @Post(':id/undo-in-van')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mashinadan Yo‘ldaga qaytarish (tahrir/avans)' })
  undoPickupInVan(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.undoPickupInVan(id, user);
  }

  @Post(':id/pickup-items')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Mijozdan olingan buyumlarni saqlash (1-qadam)' })
  recordPickupItems(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.recordPickupItems(id, dto, user);
  }

  @Patch('items/:itemId/pickup-evidence')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Buyumga nuqson isbotini biriktirish (rasm + izoh)',
  })
  setPickupItemEvidence(
    @Param('itemId') itemId: string,
    @Body() dto: PickupItemEvidenceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setPickupItemEvidence(itemId, dto, user);
  }

  @Post(':id/complete-pickup')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Olib kelishni yakunlash (2-qadam)' })
  completePickup(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.completePickup(id, user);
  }

  @Post(':id/start-delivery')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Yetkazishni boshlash' })
  startDelivery(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.startDelivery(id, user);
  }

  @Post(':id/undo-delivery-en-route')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Yetkazish «yo‘lda»ni bekor qilish (buyumlar hali yetkazilmagan bo‘lsa)',
  })
  undoDeliveryEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.undoDeliveryEnRoute(id, user);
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
    return this.ordersService.completeDelivery(id, user);
  }

  @Post(':id/on-site/claim')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida yuvish buyurtmasini olish' })
  claimOnSite(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.claimOnSite(id, user);
  }

  @Post(':id/on-site/confirm-en-route')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: "Joyida yuvish: yo'lga chiqish" })
  confirmOnSiteEnRoute(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.confirmOnSiteEnRoute(id, user);
  }

  @Post(':id/on-site/release-claim')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida: egallashni bekor (xato bosilganda)' })
  releaseOnSiteClaim(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.releaseOnSiteClaim(id, user);
  }

  @Post(':id/on-site/undo-en-route')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida: «yo‘lda»ni bekor (ish boshlanmagan bo‘lsa)' })
  undoOnSiteEnRoute(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.undoOnSiteEnRoute(id, user);
  }

  @Post(':id/on-site/undo-start-work')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary: 'Joyida: «yetib keldik»ni bekor (buyum yozilmagan bo‘lsa)',
  })
  undoOnSiteStartWork(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.undoOnSiteStartWork(id, user);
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
    return this.ordersService.recordOnSiteItems(id, dto, user);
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
    return this.ordersService.addOnSiteItems(id, dto, user);
  }

  @Post(':id/on-site/start-work')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Joyida: yetib kelindi (buyum shart emas)' })
  startOnSiteWork(
    @Param('id') id: string,
    @Body() dto: StartOnSiteWorkDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.startOnSiteWork(id, dto, user);
  }

  @Post(':id/on-site/join')
  @Roles(UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: "Joyida yuvishga qo'shilish so'rovi" })
  joinOnSite(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.joinOnSite(id, user);
  }

  @Patch(':id/on-site/washers/:workerId/approve')
  @Roles(UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Joyida qo'shilish so'rovini tasdiqlash" })
  approveOnSiteWasher(
    @Param('id') id: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.approveOnSiteWasher(id, workerId, user);
  }

  @Delete(':id/on-site/washers/:workerId')
  @Roles(UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Joyida yuvuvchini olib tashlash / so‘rovni rad etish' })
  rejectOnSiteWasher(
    @Param('id') id: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.rejectOnSiteWasher(id, workerId, user);
  }

  @Put(':id/on-site/washers')
  @Roles(UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Joyida faol yuvuvchilar ro‘yxatini belgilash' })
  setOnSiteWashers(
    @Param('id') id: string,
    @Body() dto: SetWashersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setOnSiteWashers(
      id,
      dto.washerIds,
      user,
      dto.shares,
    );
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
    const order = await this.ordersService.completeOnSite(id, user);
    if (dto.payment) {
      return this.paymentsService.collectFromCustomer(id, dto.payment, user);
    }
    return order;
  }

  @Post(':id/on-site/request-rewash')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      'Yakunlangan joyida buyurtmani qayta yuvishga ochish (to‘lov olinmaydi)',
  })
  requestOnSiteRewash(
    @Param('id') id: string,
    @Body() dto: RequestOnSiteRewashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.requestOnSiteRewash(id, dto, user);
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
    return this.ordersService.startOnSiteRewashWork(id, user, dto);
  }

  @Post(':id/customer-dropoff')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Mijoz o‘zi olib kelgan buyurtmani sexda qabul qilish',
  })
  confirmCustomerDropOff(
    @Param('id') id: string,
    @Body() dto: RecordPickupItemsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.confirmCustomerDropOff(id, dto, user);
  }

  @Post(':id/customer-collect')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz o‘zi olib ketganini tasdiqlash' })
  confirmCustomerCollect(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.confirmCustomerCollect(id, user);
  }

  @Post(':id/split')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qisman yetkazib berish — sub-buyurtma yaratish' })
  splitOrder(
    @Param('id') id: string,
    @Body() dto: SplitOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.splitOrder(id, dto, user);
  }

  @Post(':id/request-storage')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmani omborga qo'yishni boshlash (operator)" })
  requestStorage(
    @Param('id') id: string,
    @Body() dto: RequestStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.requestStorage(id, dto, user);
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
    return this.ordersService.returnToStorage(id, dto, user);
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
    return this.ordersService.returnItemsForRewash(id, dto, user);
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
    return this.ordersService.confirmIntake(id, dto, user);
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
    return this.ordersService.updateIntakeLocation(id, dto, user);
  }

  @Post(':id/confirm-storage')
  @RequiresAction(COMPANY_ACTIONS.WAREHOUSE_PLACE)
  @ApiOperation({
    summary: 'Skladga joyladim — joyni kiritib tasdiqlash (sozlanadigan rollar)',
  })
  confirmStorage(
    @Param('id') id: string,
    @Body() dto: ConfirmStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.confirmStorage(id, dto, user);
  }

  @Post(':id/update-storage')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN, UserRole.PACKAGER)
  @ApiOperation({ summary: "Ombor ma'lumotini yangilash (joy/sana/sabab)" })
  updateStorage(
    @Param('id') id: string,
    @Body() dto: UpdateStorageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateStorage(id, dto, user);
  }

  @Post('lookup/short-id')
  @Roles(
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: "Qisqa ID bo'yicha buyumni qidirish" })
  lookupShortId(@Body() dto: LookupShortIdDto) {
    return this.ordersService.lookupByShortId(dto.shortId);
  }

  @Patch(':id/urgent')
  @RequiresAction(COMPANY_ACTIONS.ORDER_MARK_URGENT)
  @ApiOperation({
    summary: 'Shoshilinchga olish / shoshilinchdan chiqarish (sozlanadigan rol)',
  })
  setOrderUrgent(
    @Param('id') id: string,
    @Body() dto: SetOrderUrgentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setUrgent(id, dto, user);
  }

  @Patch(':id/admin-details')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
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
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Olib kelish / yetkazish usulini o‘zgartirish (haydovchi ↔ mijoz)',
  })
  updateLogisticsMode(
    @Param('id') id: string,
    @Body() dto: UpdateLogisticsModeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateLogisticsMode(id, dto, user);
  }

  @Patch('items/:itemId/correction')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN, UserRole.ON_SITE_WASHER)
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
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Buyurtmadan buyumni o'chirish (operator/admin)" })
  deleteOrderItem(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.deleteOrderItem(itemId, user);
  }

  @Post(':id/items')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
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
  @Roles(UserRole.WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "O'lchab yuvishni boshlash" })
  measureAndWash(
    @Param('itemId') itemId: string,
    @Body() dto: MeasureAndWashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.measureAndWash(itemId, dto, user);
  }

  @Patch('items/:itemId/join-wash')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Yuvishga qo'shilish uchun so'rov yuborish" })
  joinWash(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.joinWash(itemId, user);
  }

  @Patch('items/:itemId/washers/:workerId/approve')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Qo'shilish so'rovini tasdiqlash (asosiy yuvuvchi/admin)",
  })
  approveWasher(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.approveWasher(itemId, workerId, user);
  }

  @Delete('items/:itemId/washers/:workerId')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Yuvuvchini olib tashlash / so'rovni rad etish" })
  rejectWasher(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.rejectWasher(itemId, workerId, user);
  }

  @Put('items/:itemId/washers')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Faol yuvuvchilar ro'yxatini belgilash (tahrirlash)",
  })
  setWashers(
    @Param('itemId') itemId: string,
    @Body() dto: SetWashersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setWashers(
      itemId,
      dto.washerIds,
      user,
      dto.shares,
      dto.leadWasherId,
    );
  }

  @Patch('items/:itemId/complete-wash')
  @Roles(UserRole.WASHER, UserRole.COMPANY_ADMIN)
  completeWash(
    @Param('itemId') itemId: string,
    @Body() dto: CompleteWashDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.completeWash(itemId, dto, user);
  }

  @Post('items/:itemId/undo-wash-start')
  @Roles(UserRole.WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yuvishni bekor qilish (xato boshlash)' })
  undoWashStart(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.undoItemAction(itemId, user, 'wash_start');
  }

  @Post('items/:itemId/undo-wash-complete')
  @Roles(UserRole.WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Yuvildi» belgisini bekor qilish' })
  undoWashComplete(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.undoItemAction(itemId, user, 'wash_complete');
  }

  @Post('items/:itemId/cancel-wash-join')
  @Roles(UserRole.WASHER, UserRole.ON_SITE_WASHER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'O‘z qo‘shilish so‘rovini / a’zoligini bekor qilish' })
  cancelWashJoin(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.cancelOwnWashJoin(itemId, user);
  }

  @Patch('items/:itemId/start-packaging')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni boshlash (+ yordamchilar)' })
  startPackaging(
    @Param('itemId') itemId: string,
    @Body() dto: StartPackagingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.startPackaging(itemId, dto, user);
  }

  @Post('items/:itemId/undo-packaging-start')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni bekor qilish (xato boshlash)' })
  undoPackagingStart(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.undoItemAction(itemId, user, 'pack_start');
  }

  @Post('items/:itemId/undo-packaging-complete')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Qadoqlandi» belgisini bekor qilish' })
  undoPackagingComplete(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.undoItemAction(itemId, user, 'pack_complete');
  }

  @Post('items/:itemId/cancel-packaging-join')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'O‘z qadoqlash qo‘shilishini bekor qilish' })
  cancelPackagingJoin(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.cancelOwnPackagingJoin(itemId, user);
  }

  @Patch('items/:itemId/join-packaging')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlashga qo'shilish uchun so'rov yuborish" })
  joinPackaging(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.joinPackaging(itemId, user);
  }

  @Patch('items/:itemId/packagers/:workerId/approve')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlash so'rovini tasdiqlash (asosiy/admin)" })
  approvePackager(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.approvePackager(itemId, workerId, user);
  }

  @Delete('items/:itemId/packagers/:workerId')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qadoqlovchini olib tashlash / so'rovni rad etish" })
  rejectPackager(
    @Param('itemId') itemId: string,
    @Param('workerId') workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.rejectPackager(itemId, workerId, user);
  }

  @Put('items/:itemId/packagers')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Faol qadoqlovchilar ro'yxatini belgilash" })
  setPackagers(
    @Param('itemId') itemId: string,
    @Body() dto: SetPackagersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setPackagers(itemId, dto.packagerIds, user, dto.shares);
  }

  @Patch('items/:itemId/complete-packaging')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qadoqlashni yakunlash' })
  completePackaging(
    @Param('itemId') itemId: string,
    @Body() dto: PackageItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.completePackaging(itemId, dto, user);
  }

  @Post('items/:itemId/rewash')
  @Roles(UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  rewashItem(
    @Param('itemId') itemId: string,
    @Body() dto: RewashItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.rewashItem(itemId, dto, user);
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
    return this.ordersService.updateItemStatus(itemId, dto, user);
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
    return this.ordersService.lookupAndUpdateByShortId(shortId, dto, user);
  }
}
