import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { LedgerService } from './ledger.service';

@ApiTags('Defter')
@ApiBearerAuth()
@Controller('ledger')
@UseGuards(RolesGuard)
export class LedgerController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get('balances')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Hisoblar balansi (naqd, Click, bank va h.k.)' })
  getBalances() {
    return this.ledgerService.getBalances();
  }

  /**
   * Hozir kassada (daftar bo'yicha) qancha naqd bor — oylik berish oynasi
   * yetmasligini OLDINDAN aytishi uchun. Kassir ham ko'radi: pulni u beradi.
   */
  @Get('cash')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Kassadagi naqd qoldig‘i (daftar bo‘yicha)' })
  async getCash() {
    return { cash: (await this.ledgerService.cashOnHand()).toFixed(2) };
  }

  @Get('reconcile')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Defterni mavjud jadvallar bilan solishtirish (drift tekshiruvi)',
  })
  reconcile() {
    return this.ledgerService.reconcile();
  }

  @Post('rebuild')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Defterni mavjud jadvallardan qayta qurish (backfill, admin)',
  })
  rebuild() {
    return this.ledgerService.rebuild();
  }
}
