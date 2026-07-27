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
  @ApiOperation({ summary: 'Hisoblar balansi (naqd, click, terminal va h.k.)' })
  getBalances() {
    return this.ledgerService.getBalances();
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
