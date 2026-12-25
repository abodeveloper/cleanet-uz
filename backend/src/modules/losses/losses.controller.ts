import { Body, Controller, Get, Param, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { SerialWritesInterceptor } from '../../common/concurrency/serial-writes.interceptor';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { LossListQueryDto, ReopenLossCaseDto, ResolveLossCaseDto } from './dto/losses.dto';
import { LossesService } from './losses.service';

/**
 * Yo'qotishlar ish joyi.
 *
 * Butun sahifa bitta sozlanadigan amal ostida: `LOSS_RESOLVE`. Menyuni
 * yashirish himoya EMAS, shuning uchun har bir endpoint ham guard bilan.
 */
@ApiTags('Topilmagan buyumlar')
@ApiBearerAuth()
@Controller('losses')
@UseGuards(RolesGuard, ActionPermissionGuard)
@UseInterceptors(SerialWritesInterceptor)
export class LossesController {
  constructor(private readonly lossesService: LossesService) {}

  @Get()
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({ summary: 'Topilmagan buyum ishlari ro‘yxati' })
  list(@Query() query: LossListQueryDto) {
    return this.lossesService.list(query);
  }

  @Get('counts')
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({ summary: 'Bo‘lim sonlari (ochiq / kechikkan / yopilgan)' })
  counts() {
    return this.lossesService.counts();
  }

  @Get('staff-options')
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({ summary: 'Jarima yozish uchun faol xodimlar ro‘yxati' })
  staffOptions() {
    return this.lossesService.staffOptions();
  }

  @Get(':id')
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({ summary: 'Bitta ish: tafsilot, tovon va jarima yozuvlari' })
  detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.lossesService.detail(id, user);
  }

  /**
   * Ish BIRIKTIRILMAYDI va bu ataylab: biriktirish hech narsani harakatga
   * keltirmasdi — gilamni baribir o'sha odam izlar, qaror esa shu huquqdagi
   * hamma odamda qolar edi. Javobgarlik izi yopishda qoladi (`closed_by`).
   */
  @Post(':id/resolve')
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({ summary: 'Ishni natija va xulosa bilan yopish' })
  resolve(
    @Param('id') id: string,
    @Body() dto: ResolveLossCaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lossesService.resolve(id, dto, user);
  }

  @Post(':id/reopen')
  @RequiresAction(COMPANY_ACTIONS.LOSS_RESOLVE)
  @ApiOperation({
    summary: 'Qo‘lda yopilgan ishni qayta ochish (tovon/jarima tuzatish)',
  })
  reopen(
    @Param('id') id: string,
    @Body() dto: ReopenLossCaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lossesService.reopen(id, dto, user);
  }
}
