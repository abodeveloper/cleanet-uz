import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CustomersListQueryDto } from './dto/customers-list-query.dto';
import { DebtorsQueryDto, UpdateDebtDueDto } from './dto/debtors-query.dto';
import { CheckCustomerPhoneQueryDto } from './dto/check-customer-phone-query.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { CustomersService } from './customers.service';
import { CustomerStaffAddressesService } from './customer-staff-addresses.service';
import { CustomerAddressDto } from './dto/customer-address.dto';
import {
  CreateCustomerDto,
  MergeCustomerDto,
  UpdateCustomerDto,
  UpdateCustomerLocationDto,
} from './dto/customer.dto';
import { UpdateCustomerActiveDto } from './dto/update-customer-active.dto';
import { UpdateCustomerBlacklistDto } from './dto/update-customer-blacklist.dto';
import {
  UpdateCustomerPromoSmsConsentDto,
  UpdateCustomerSmsOptOutDto,
} from './dto/update-customer-sms-opt-out.dto';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import {
  OnePerRequest,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';

@ApiTags('Mijozlar')
@ApiBearerAuth()
@Controller('customers')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class CustomersController {
  constructor(
    private readonly customersService: CustomersService,
    private readonly addresses: CustomerStaffAddressesService,
  ) {}

  @Get()
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  findAll(@Query() query: CustomersListQueryDto) {
    return this.customersService.findAll(query);
  }

  @Get('stage-counts')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Bosqichlar soni (Qiziqqan / Mijoz / Doimiy / Yo‘qotilgan)' })
  stageCounts(@Query() query: CustomersListQueryDto) {
    return this.customersService.stageCounts(query);
  }

  @Get('map')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Mijozlar xaritasi — joyi kiritilgan mijozlar nuqtalari' })
  findMapPoints(@Query() query: CustomersListQueryDto) {
    return this.customersService.findMapPoints(query);
  }

  @Get('check-phone')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Telefon raqam bandligini tekshirish' })
  checkPhone(@Query() query: CheckCustomerPhoneQueryDto) {
    return this.customersService.checkPhoneAvailability(
      query.phoneNumber,
      query.excludeId,
    );
  }

  @Get('debtors')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Qarzdorlar ro'yxati" })
  findDebtors(@Query() query: DebtorsQueryDto) {
    return this.customersService.findDebtors(query);
  }

  @Get('debtors/summary')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Qarzdorlar bo'yicha umumiy ko'rsatkichlar" })
  getDebtorsSummary() {
    return this.customersService.getDebtorsSummary();
  }

  @Patch(':id/debt-due')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Qarz qaytarish va'da sanasini belgilash" })
  updateDebtDue(@Param('id') id: string, @Body() dto: UpdateDebtDueDto) {
    return this.customersService.updateDebtDue(id, dto.debtDueAt);
  }

  // NestJS 11 (path-to-regexp v8): `:id/...` GET marshrutlari `:id` dan OLDIN bo‘lishi shart,
  // aks holda `location-history` hech qachon map bo‘lmaydi.
  @Get(':id/location-history')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: 'Mijoz lokatsiya yangilanishlari tarixi' })
  getLocationHistory(@Param('id') id: string) {
    return this.customersService.getLocationHistory(id);
  }

  @Get(':id/debt-due-history')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Qarz qaytarish sanasi o‘zgarishlari (kim / qachon)',
  })
  getDebtDueHistory(@Param('id') id: string) {
    return this.customersService.getDebtDueHistory(id);
  }

  @Get(':id/duplicates')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Shu odamning takror kartasi bo‘lishi mumkin bo‘lganlar' })
  duplicates(@Param('id', ParseUUIDPipe) id: string) {
    return this.customersService.duplicates(id);
  }

  @Post(':id/merge')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Boshqa kartani shu kartaga qo‘shish (faqat rahbar)' })
  merge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MergeCustomerDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.merge(id, dto.otherId, user.userId);
  }

  @Get(':id/addresses')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Manzillari — mijoz ilovasidagi ro‘yxatning o‘zi' })
  savedAddresses(@Param('id', ParseUUIDPipe) id: string) {
    return this.addresses.list(id);
  }

  @Get(':id/links')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Ulangan hisoblari — Telegram, Instagram, ilova' })
  links(@Param('id', ParseUUIDPipe) id: string) {
    return this.addresses.links(id);
  }

  @Post(':id/addresses')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  createAddress(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CustomerAddressDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.addresses.create(id, dto, user.userId);
  }

  @Put(':id/addresses/:addressId')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  updateAddress(
    @Param('id', ParseUUIDPipe) id: string,
    // `card` — kartadagi, hali nomi yozilmagan manzil.
    @Param('addressId') addressId: string,
    @Body() dto: CustomerAddressDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.addresses.update(id, addressId, dto, user.userId);
  }

  @Put(':id/addresses/:addressId/main')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  makeMainAddress(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.addresses.makeMain(id, addressId, user.userId);
  }

  @Delete(':id/addresses/:addressId')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  removeAddress(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('addressId') addressId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.addresses.remove(id, addressId, user.userId);
  }

  @Get(':id')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.CASHIER,
  )
  findOne(@Param('id') id: string) {
    return this.customersService.findOneForCard(id);
  }

  @Post()
  @UseInterceptors(SerialWritesInterceptor)
  @OnePerRequest()

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yangi mijoz yaratish' })
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: AuthUser) {
    return this.customersService.create(dto, user.userId);
  }

  @Patch(':id/location')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.DRIVER, UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz lokatsiyasini yangilash' })
  async updateLocation(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerLocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    const isDriver = user.role === UserRole.DRIVER;
    if (isDriver) {
      await this.customersService.assertDriverCanPin(id, user.userId);
    }
    return this.customersService.updateLocation(id, dto, user.userId, {
      unverified: isDriver,
    });
  }

  @Patch(':id/active')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijozni faollashtirish yoki nofaol qilish' })
  setActive(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerActiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.setActive(id, dto.isActive, user.userId);
  }

  @Patch(':id/blacklist')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijozni qora ro‘yxatga qo‘shish yoki olib tashlash' })
  setBlacklisted(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerBlacklistDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.setBlacklisted(
      id,
      dto.isBlacklisted,
      user.userId,
    );
  }

  @Patch(':id/sms-opt-out')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Mijoz SMS olishdan voz kechdi / qayta rozi bo‘ldi',
  })
  setSmsOptOut(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerSmsOptOutDto,
  ) {
    return this.customersService.setSmsOptOut(id, dto.smsOptOut);
  }

  @Patch(':id/promo-sms-consent')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Mijoz aksiya SMS’iga rozi bo‘ldi / roziligini qaytarib oldi',
  })
  setPromoSmsConsent(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerPromoSmsConsentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.setPromoSmsConsent(id, dto.consent, user.userId);
  }

  @Patch(':id')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.update(id, dto, user.userId);
  }

  @Delete(':id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Mijozni butunlay o'chirish (faqat admin, tarixsiz)" })
  remove(@Param('id') id: string) {
    return this.customersService.remove(id);
  }
}
