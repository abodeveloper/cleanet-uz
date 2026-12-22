import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import {
  OnePerRequest,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { MoneyPlaceKind, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  CreateMoneyTransferDto,
  MoneyTransfersQueryDto,
  RejectMoneyTransferDto,
  SaveCardDto,
  ClickSettlementDto,
  SetOpeningDto,
  CreateOwnerMovementDto,
  CancelOwnerMovementDto,
  OwnerMoveHintDto,
  CountCashShiftDto,
  CashShiftQueryDto,
  RejectCashShiftDto,
} from './dto/money-transfer.dto';
import { CashShiftService } from './cash-shift.service';
import { MoneyPlacesService } from './money-places.service';
import { OwnerMoneyService } from './owner-money.service';

/**
 * Kassalar (pul joylari) va o'tkazmalar. Kim qaysi kassani boshqarishi
 * `money-place-rules.ts` da — bu yerda faqat sahifaga kira oladigan rollar.
 */
@ApiTags('Kassalar')
@ApiBearerAuth()
@Controller('money')
@UseGuards(RolesGuard)
@UseInterceptors(SerialWritesInterceptor)
@Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
export class MoneyController {
  constructor(
    private readonly money: MoneyPlacesService,
    private readonly owner: OwnerMoneyService,
    private readonly shifts: CashShiftService,
  ) {}

  @Get('places')
  @ApiOperation({ summary: 'Kassalar va ulardagi naqd' })
  places(@CurrentUser() user: AuthUser) {
    return this.money.list(user);
  }

  /**
   * Kartaga o'tkazmani kiritadigan har kim uchun (sinf darajasidagi rollar
   * bu yerda almashtiriladi): faqat nom, balanssiz.
   */
  @Get('cards')
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.DRIVER,
    UserRole.ON_SITE_WASHER,
    // Sex stolida avansni yuvuvchi/qadoqlovchi ham qabul qiladi.
    UserRole.WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({ summary: 'Faol kartalar (kartaga o‘tkazma uchun)' })
  cards() {
    return this.money.activeCards();
  }

  @Post('cards')
  @OnePerRequest()
  @ApiOperation({ summary: 'Karta qo‘shish (rahbar)' })
  createCard(@Body() dto: SaveCardDto, @CurrentUser() user: AuthUser) {
    return this.money.saveCard(dto, user);
  }

  @Patch('cards/:id')
  @ApiOperation({ summary: 'Kartani tahrirlash yoki arxivlash (rahbar)' })
  updateCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCardDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.money.saveCard({ ...dto, id }, user);
  }

  @Put('places/:id/opening')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Boshlang‘ich qoldiqni kiritish yoki tuzatish' })
  setOpening(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetOpeningDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.money.setOpening(id, dto.amount, user);
  }

  @Get('owner')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar olgan va kiritgan pul' })
  ownerMovements(@CurrentUser() user: AuthUser) {
    return this.owner.list(user);
  }

  @Get('owner/summary')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar ola oladigan bo‘sh pul (qo‘ldagi pul − majburiyatlar − zaxira)' })
  ownerSummary(@CurrentUser() user: AuthUser) {
    return this.owner.summary(user);
  }

  @Put('owner/reserve')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar hisobidagi zaxirani o‘zgartirish' })
  setOwnerReserve(@Body() dto: SetOpeningDto, @CurrentUser() user: AuthUser) {
    return this.owner.setReserve(dto.amount, user);
  }

  @Post('places/:id/move-hint')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: '«Rahbar kassasidagi pul qutidami?» savoliga javob (bir marta)' })
  answerMoveHint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OwnerMoveHintDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.money.answerOwnerMoveHint(id, dto.inDrawer, user);
  }

  @Post('bank')
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Bank hisobini qo‘shish (rahbar)' })
  addBank(@CurrentUser() user: AuthUser) {
    return this.money.addBank(user);
  }

  @Post('drawers')
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qo‘shimcha naqd kassa ochish (rahbar)' })
  createDrawer(@Body() dto: SaveCardDto, @CurrentUser() user: AuthUser) {
    return this.money.saveCard(dto, user, MoneyPlaceKind.CASH_DRAWER);
  }

  @Patch('drawers/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qo‘shimcha kassani tahrirlash yoki yopish (rahbar)' })
  updateDrawer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCardDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.money.saveCard({ ...dto, id }, user, MoneyPlaceKind.CASH_DRAWER);
  }

  @Post('owner')
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar pul oldi / kiritdi (foyda-zararga ta’sir qilmaydi)' })
  createOwnerMovement(@Body() dto: CreateOwnerMovementDto, @CurrentUser() user: AuthUser) {
    return this.owner.create(dto, user);
  }

  @Post('owner/:id/cancel')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar yozuvini bekor qilish' })
  cancelOwnerMovement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOwnerMovementDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.owner.cancel(id, dto.reason, user);
  }

  @Post('click-settlement')
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Click → bank tushumi (bankka tushgan summa + komissiya)' })
  settleClick(@Body() dto: ClickSettlementDto, @CurrentUser() user: AuthUser) {
    return this.money.settleClick(dto, user);
  }

  @Get('transfers')
  @ApiOperation({ summary: 'O‘tkazmalar: kutilayotgan yoki tarix' })
  transfers(@Query() q: MoneyTransfersQueryDto, @CurrentUser() user: AuthUser) {
    return this.money.listTransfers(user, q.scope ?? 'pending');
  }

  @Post('transfers')
  @ApiOperation({ summary: 'Pul topshirish (oluvchi tasdiqlaguncha kutadi)' })
  create(@Body() dto: CreateMoneyTransferDto, @CurrentUser() user: AuthUser) {
    return this.money.create(dto, user);
  }

  @Post('transfers/:id/confirm')
  @ApiOperation({ summary: 'Kelgan pulni qabul qilish' })
  confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.money.confirm(id, user);
  }

  @Post('transfers/:id/reject')
  @ApiOperation({ summary: 'Kelgan pulni rad etish (pul kelmadi)' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectMoneyTransferDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.money.reject(id, user, dto.note);
  }

  @Post('transfers/:id/cancel')
  @ApiOperation({ summary: 'Topshirishni bekor qilish (hali qabul qilinmagan)' })
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.money.cancel(id, user);
  }

  // --- Smena topshirish (kassa-model.md, 6-qoida) ---------------------------

  @Get('shifts')
  @ApiOperation({ summary: 'Kassaning smena topshirishlari' })
  listShifts(@Query() q: CashShiftQueryDto, @CurrentUser() user: AuthUser) {
    return this.shifts.list(q.placeId, user);
  }

  @Post('shifts')
  @ApiOperation({ summary: 'Smena topshirish: ketayotgan kassir pulni sanadi' })
  countShift(@Body() dto: CountCashShiftDto, @CurrentUser() user: AuthUser) {
    return this.shifts.count(dto, user);
  }

  @Post('shifts/:id/accept')
  @ApiOperation({ summary: 'Smenani qabul qilish (kelayotgan kassir)' })
  acceptShift(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.shifts.accept(id, user);
  }

  @Post('shifts/:id/reject')
  @ApiOperation({ summary: 'Smenani rad etish — pul sanoqqa mos emas' })
  rejectShift(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectCashShiftDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shifts.reject(id, dto.note, user);
  }

  @Post('shifts/:id/cancel')
  @ApiOperation({ summary: 'Sanoqni bekor qilish (sanagan kassir)' })
  cancelShift(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.shifts.cancel(id, user);
  }
}
