import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { SearchPaginationQueryDto } from '../../common/dto/search-query.dto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { BonusListsService } from './bonus-lists.service';
import { BonusService } from './bonus.service';
import { CustomerGiftsService } from './customer-gifts.service';
import {
  GiftCodeQueryDto,
  GiveGiftDto,
  ScanCustomerQrDto,
  UpdateBonusProgramDto,
} from './dto/bonus.dto';

/**
 * Bonus dasturi va mijozga sovg'a. Sozlamani o'zgartirish — FAQAT rahbar
 * (`@Roles`). Mijozga sovg'a (chegirma yoki bonus) — sozlanadigan
 * `CUSTOMER_GIFT` (default faqat rahbar; rahbar 2026-12-03 tasdiqladi:
 * shikoyatni operator eshitadi, uni darhol yumshata olsin). Ilgari qo'lda
 * bonus faqat `@Roles(COMPANY_ADMIN)` edi — o'rniga shu; xodim o'ziga yoki
 * tanishiga yozib qo'ymasin deb boshqa xodim bersa rahbarga xabar boradi.
 */
@ApiTags('Bonus')
@ApiBearerAuth()
@Controller('bonus')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class BonusController {
  constructor(
    private readonly bonus: BonusService,
    private readonly gifts: CustomerGiftsService,
    private readonly lists: BonusListsService,
  ) {}

  @Get('program')
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Bonus dasturi sozlamasi' })
  program() {
    return this.bonus.currentProgram();
  }

  @Put('program')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Bonus dasturini o‘zgartirish (rahbar)' })
  updateProgram(@Body() dto: UpdateBonusProgramDto) {
    return this.bonus.updateProgram(dto);
  }

  @Get('summary')
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Mijozlardagi bonus va shu oy hisobi' })
  summary() {
    return this.bonus.summary();
  }

  @Get('customers')
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Kimda qancha bonus bor' })
  customers(@Query() query: SearchPaginationQueryDto) {
    return this.lists.customers(query);
  }

  @Get('gifts')
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Xodimlar bergan sovg‘alar' })
  givenGifts(@Query() query: PaginationQueryDto) {
    return this.lists.gifts(query);
  }

  /**
   * Kabinetdagi «Bonus» QR'i — qabulxona/kassada mijozni topish. Mijozlar
   * ro'yxatini ko'ra oladigan rollar (`CustomersController` bilan bir xil).
   * GET — faqat o'qiydi, hech narsa o'zgartirmaydi.
   */
  @Get('scan')
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: 'Mijoz QR kodini skanerlash' })
  scan(@Query() dto: ScanCustomerQrDto) {
    return this.gifts.scan(dto.code);
  }

  /**
   * Mijoz sahifasi «Sovg'alar»: bonus, berilgan sovg'alar, aksiyalar.
   * Ko'rish ochiq — operator mijozga aytib bera oladi.
   */
  @Get('customers/:id')
  // Ichki sabab va izoh bor — mijoz kartasini ko'radiganlar bilan bir xil.
  @Roles(
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: 'Mijoz bonusi, sovg‘alari va aksiyalari' })
  customer(@Param('id', ParseUUIDPipe) id: string) {
    return this.gifts.view(id);
  }

  @Get('customers/:id/gift-code')
  @RequiresAction(COMPANY_ACTIONS.CUSTOMER_GIFT)
  @ApiOperation({ summary: 'Shaxsiy promokod uchun bo‘sh kod' })
  giftCode(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: GiftCodeQueryDto,
  ) {
    return this.gifts.suggestCode(id, query);
  }

  @Post('customers/:id/gifts')
  @RequiresAction(COMPANY_ACTIONS.CUSTOMER_GIFT)
  @ApiOperation({ summary: 'Mijozga sovg‘a berish (chegirma yoki bonus)' })
  give(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GiveGiftDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.gifts.give(id, dto, user);
  }

  @Post('gifts/:giftId/revoke')
  @RequiresAction(COMPANY_ACTIONS.CUSTOMER_GIFT)
  @ApiOperation({ summary: 'Ishlatilmagan chegirma sovg‘asini qaytarib olish' })
  revoke(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.gifts.revoke(giftId, user);
  }
}
