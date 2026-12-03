import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { BonusService } from './bonus.service';
import { GrantBonusDto, UpdateBonusProgramDto } from './dto/bonus.dto';

/**
 * Bonus dasturi. Sozlamani o'zgartirish va mijozga QO'LDA bonus berish —
 * FAQAT rahbar (serverda `@Roles`): bonus — kompaniya puliga teng va'da,
 * xodim o'ziga yoki tanishiga yozib qo'ysa — o'g'irlik yo'li. Rad etilgan
 * variant: sozlanadigan amal (`COMPANY_ACTION_CATALOG`) — hozircha bitta
 * odam qaror qiladi, to'rtta ulanish keraksiz murakkablik.
 */
@ApiTags('Bonus')
@ApiBearerAuth()
@Controller('bonus')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class BonusController {
  constructor(private readonly bonus: BonusService) {}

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
  @ApiOperation({ summary: 'Mijozlardagi bonus jami' })
  summary() {
    return this.bonus.summary();
  }

  /** Mijoz sahifasi: balans ko'rinadi — operator mijozga aytib bera oladi. */
  @Get('customers/:id')
  @ApiOperation({ summary: 'Mijoz bonusi va tarixi' })
  customer(@Param('id', ParseUUIDPipe) id: string) {
    return this.bonus.customerView(id);
  }

  @Post('customers/:id/grant')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijozga qo‘lda bonus berish (rahbar)' })
  grant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GrantBonusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bonus.grantManual(id, dto.amount, dto.note, user.userId);
  }
}
