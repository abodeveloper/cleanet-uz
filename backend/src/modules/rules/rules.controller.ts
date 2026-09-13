import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  AnnounceRulesDto,
  CreateRuleSectionDto,
  ReorderRulesDto,
  UpsertRuleSectionDto,
} from './dto/rules.dto';
import { RulesService } from './rules.service';

@ApiTags('Ichki tartib-qoidalar')
@ApiBearerAuth()
@Controller('rules')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class RulesController {
  constructor(private readonly rulesService: RulesService) {}

  // O'qish — HAMMA rolga. Qo'llanmaning ma'nosi shu: har xodim o'z
  // vazifasini va umumiy tartibni bilib olsin.
  @Get()
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  @ApiOperation({ summary: 'Ichki tartib-qoidalar (rol bo‘yicha belgilangan)' })
  list(@CurrentUser() user: AuthUser) {
    return this.rulesService.listForUser(user);
  }

  @Get('manage')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Tahrir ko‘rinishi (yashirilganlari bilan)' })
  manage() {
    return this.rulesService.listForEditor();
  }

  @Post()
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Korxonaning o‘z bo‘limini qo‘shish' })
  create(@Body() dto: CreateRuleSectionDto, @CurrentUser() user: AuthUser) {
    return this.rulesService.create(dto, user);
  }

  @Post('reorder')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Bo‘limlar tartibini o‘zgartirish' })
  reorder(@Body() dto: ReorderRulesDto, @CurrentUser() user: AuthUser) {
    return this.rulesService.reorder(dto, user);
  }

  @Post('reset')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Butun qo‘llanmani shablonga qaytarish' })
  resetAll(@CurrentUser() user: AuthUser) {
    return this.rulesService.resetAll(user);
  }

  @Post('announce')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({
    summary: 'Xodimlarga «qoidalar yangilandi» xabarini yuborish',
  })
  announce(@Body() dto: AnnounceRulesDto, @CurrentUser() user: AuthUser) {
    return this.rulesService.announce(dto, user);
  }

  @Patch(':key')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Bo‘limni tahrirlash' })
  update(
    @Param('key') key: string,
    @Body() dto: UpsertRuleSectionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rulesService.update(key, dto, user);
  }

  @Post(':key/reset')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Bo‘limni shablon matniga qaytarish' })
  reset(@Param('key') key: string, @CurrentUser() user: AuthUser) {
    return this.rulesService.reset(key, user);
  }

  @Delete(':key')
  @RequiresAction(COMPANY_ACTIONS.RULES_EDIT)
  @ApiOperation({ summary: 'Bo‘limni ro‘yxatdan olib tashlash' })
  remove(@Param('key') key: string, @CurrentUser() user: AuthUser) {
    return this.rulesService.remove(key, user);
  }
}
