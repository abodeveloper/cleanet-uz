import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  OrderRequestOutcomeDto,
  OrderRequestPhoneDto,
  OrderRequestsQueryDto,
  OrderRequestMatchDto,
  OrderRequestInboxQueryDto,
  OrderRequestMergeDto,
  OrderRequestAssignDto,
  OrderRequestReminderDto,
  OrderRequestCallStartDto,
  OrderRequestPlanCallDto,
  OrderRequestPlanCallsDto,
} from './dto/order-request.dto';
import { companyMoneyHidden } from '../reports/company-money-visibility';
import { OrderRequestsService } from './order-requests.service';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

/** Qo'ng'iroq qilib buyurtma ochadiganlar — qo'ng'iroqlar bo'limi bilan bir xil. */
const HANDLERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

@ApiTags('Murojaatlar')
@ApiBearerAuth()
@Controller('order-requests')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class OrderRequestsController {
  constructor(private readonly service: OrderRequestsService) {}

  @Get('inbox')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: '«Murojaatlar» — hamma kanal, ko‘rinish va kanal bo‘yicha',
  })
  inbox(
    @Query() query: OrderRequestInboxQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    // Eski havolalar: `view=mine` → «Meniki», `view=open` → «Hammasi · Ishlanmoqda».
    const legacy =
      query.view === 'mine' ? 'mine' : query.view === 'open' ? 'all' : null;
    return this.service.inbox({
      view:
        query.view === 'mine'
          ? 'waiting'
          : query.view === 'open'
            ? 'working'
            : (query.view ?? 'waiting'),
      scope: legacy ?? query.scope,
      role: user.role,
      channel: query.channel,
      q: query.q,
      owner: query.owner,
      page: query.page,
      limit: query.limit,
      userId: user.userId,
    });
  }

  @Get('inbox/team')
  @Roles(UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      '«Umumiy holat» — ochiq murojaatlar mas‘ul bo‘yicha (rahbar, menejer)',
  })
  inboxTeam() {
    return this.service.inboxTeam();
  }

  @Get('inbox/holders')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary:
      'Bo‘sh ro‘yxat o‘rnida: ochiq murojaatlar hozir kimda (AI, xodimlar)',
  })
  inboxHolders() {
    return this.service.inboxHolders();
  }

  @Get('board')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary:
      '«Bosqichlar» — murojaatlar holat bo‘yicha; scope=mine — o‘ziniki va hech kim olmagani',
  })
  board(
    @CurrentUser() user: AuthUser,
    @Query('days') days?: string,
    @Query('scope') scope?: string,
  ) {
    return this.service.board(
      Number(days) || 7,
      scope === 'mine' ? user.userId : null,
    );
  }

  @Get('my-stages')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Operator bosh sahifasi: bosqichlardagi sonlari' })
  myStages(@CurrentUser() user: AuthUser) {
    return this.service.myStages(user.userId);
  }

  @Get('inbox/counts')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Ko‘rinish va kanal sonlari (menyu belgisi)' })
  inboxCounts(@CurrentUser() user: AuthUser) {
    return this.service.inboxCountsForTenant(user.userId, user.role);
  }

  @Get('assignees')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaat berish mumkin bo‘lgan xodimlar' })
  assignees() {
    return this.service.assignees();
  }

  @Get('call-context/:callId')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary:
      'Kiruvchi qo‘ng‘iroq kartasi: kim, ochiq murojaat, oxirgi buyurtma',
  })
  callContext(@Param('callId', ParseUUIDPipe) callId: string) {
    return this.service.callContext(callId);
  }

  @Get('phone-lookup')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary:
      '«Qo‘ng‘iroq keldi» — raqam kimniki, ochiq murojaati va raqamsiz yozganlar',
  })
  phoneLookup(@Query('phone') phone: string) {
    return this.service.phoneLookup(phone ?? '');
  }

  @Get('winback')
  // Ko'rish — «Mijozlar» ni ko'radigan hamma; rejalashtirish — pastda.
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
  )
  @ApiOperation({
    summary: 'Odatdagi vaqtida qaytmagan mijozlar va qaytarish holati',
  })
  async winback(@CurrentUser() user: AuthUser) {
    const list = await this.service.winbackList();
    // Qaytganlar buyurtmalarining JAMI summasi — korxona tushumi; bitta
    // mijozning xarajati (`items[].spent`) ish uchun kerak, u qoladi.
    return companyMoneyHidden(user.role)
      ? { ...list, returned: { ...list.returned, revenue: null } }
      : list;
  }

  @Post('plan-calls')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      'Bir nechta qaytmagan mijozga qaytarish qo‘ng‘irog‘ini rejalashtirish',
  })
  planCalls(
    @Body() dto: OrderRequestPlanCallsDto,
    @CurrentUser() user: AuthUser,
  ) {
    // Operator faqat o'ziga rejalashtiradi; boshqaga berish — rahbar/menejer.
    const owner =
      user.role === UserRole.OPERATOR ? null : (dto.ownerId ?? null);
    return this.service.planCallsFor(dto.customerIds, user, owner);
  }

  @Post('plan-call')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      'Qaytmagan mijozga qo‘ng‘iroq rejalashtirish — murojaat ochiladi (reja)',
  })
  planCall(
    @Body() dto: OrderRequestPlanCallDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.planCallFor(dto.customerId, user);
  }

  @Post('call-start')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'Qo‘ng‘iroq keldi — odamning murojaatini ochish yoki yaratish',
  })
  callStart(
    @Body() dto: OrderRequestCallStartDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.startCall(dto, user);
  }

  @Get(':id/reminders')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaatdagi ochiq eslatmalar' })
  reminders(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.reminders(id);
  }

  @Post(':id/reminders')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'Murojaatga eslatma qo‘yish (masalan: ertaga rasm yuborish)',
  })
  addReminder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestReminderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.addReminder(id, dto, user);
  }

  @Delete(':id/reminders/:reminderId')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Eslatmani olib tashlash' })
  cancelReminder(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('reminderId', ParseUUIDPipe) reminderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.cancelReminder(id, reminderId, user);
  }

  @Get(':id/bot-chat')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Telegram botdagi AI suhbati (faqat o‘qish)' })
  botChat(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.botChat(id);
  }

  @Get()
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Botdan kelgan buyurtma so'rovlari" })
  list(@Query() query: OrderRequestsQueryDto, @CurrentUser() user: AuthUser) {
    // «Meniki» — mijoz `mine=me` yuboradi, kimligi tokendan.
    return this.service.list({
      ...query,
      mine: query.mine ? user.userId : undefined,
    });
  }

  @Get('stage-counts')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Lead bosqichlari soni (tablar)' })
  stageCounts(@Query('source') source?: string) {
    return this.service.stageCountsForTenant(source || null);
  }

  @Get('customer/:customerId')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Odamning hamma murojaati (mijoz kartasi)' })
  forCustomer(@Param('customerId', ParseUUIDPipe) customerId: string) {
    return this.service.forCustomer(customerId);
  }

  @Get('source-counts')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'Manba bo‘yicha soni (bot, javobsiz, operator, reja)',
  })
  sourceCounts(@Query('view') view?: string) {
    return this.service.sourceCounts(view === 'closed' ? 'closed' : 'open');
  }

  @Get(':id')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Bitta so'rov — buyurtma formasidagi ma'lumotnoma" })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post(':id/calling')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "«Hozir qo'ng'iroq qilyapman» belgisi" })
  calling(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.markCalling(id, user);
  }

  @Delete(':id/calling')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary:
      "Qo'ng'iroq natijasiz tugadi — «qo'ng'iroq qilyapti» belgisini olish",
  })
  releaseCalling(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.releaseCalling(id, user);
  }

  @Post(':id/outcome')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Qo'ng'iroq natijasi" })
  outcome(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestOutcomeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.outcome(id, dto, user);
  }

  @Post(':id/phone')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Telefonsiz murojaatga (Instagram) raqam yozish' })
  attachPhone(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestPhoneDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.attachPhone(id, dto.phone, user.userId);
  }

  @Post(':id/claim')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Leadni navbatdan olish (mas'ul bo'lish)" })
  claim(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    // Rahbar va menejer boshqa operator olganini ham o'ziga ola oladi.
    return this.service.claimLead(id, user, user.role !== UserRole.OPERATOR);
  }

  @Post(':id/assign')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaatni boshqa xodimga berish' })
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestAssignDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.assignLead(
      id,
      dto.userId,
      user,
      user.role !== UserRole.OPERATOR,
    );
  }

  @Post(':id/release')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Leadni navbatga qaytarish' })
  release(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.releaseLead(id, user, user.role !== UserRole.OPERATOR);
  }

  @Get(':id/duplicates')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Shu odamning boshqa ochiq murojaatlari' })
  duplicates(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.duplicates(id);
  }

  @Post(':id/merge')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'Shu odamning boshqa murojaatini shu murojaatga qo‘shish',
  })
  merge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestMergeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.merge(id, dto.otherId, user);
  }

  @Post(':id/match')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: '«Bazadagi mijoz — shu odammi?» javobi' })
  match(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestMatchDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.confirmMatch(id, dto.confirm, user.userId);
  }

  @Patch(':id/unblock')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Soxta deb belgilangan chatdan to'siqni olib tashlash",
  })
  unblock(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.unblock(id);
  }
}
