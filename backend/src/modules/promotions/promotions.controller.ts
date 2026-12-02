import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { CreatePromotionDto, UpdatePromotionDto } from './dto/promotions.dto';
import { PromotionsAdminService } from './promotions-admin.service';

/**
 * «Aksiyalar» sahifasi. Hammasi `PROMOTIONS_MANAGE` (default faqat rahbar):
 * aksiya — kompaniya pulini chegirmaga aylantiradigan qaror. Buyurtmaga kod
 * qo'shish bu yerda EMAS — `orders.controller.ts` (`:id/promo`).
 */
@ApiTags('Aksiyalar')
@ApiBearerAuth()
@Controller('promotions')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class PromotionsController {
  constructor(private readonly admin: PromotionsAdminService) {}

  @Get()
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Aksiyalar ro‘yxati (natijalari bilan)' })
  list() {
    return this.admin.list();
  }

  @Get(':id')
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.get(id);
  }

  @Post()
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Yangi aksiya' })
  create(@Body() dto: CreatePromotionDto, @CurrentUser() user: AuthUser) {
    return this.admin.create(dto, user.userId);
  }

  @Patch(':id')
  @RequiresAction(COMPANY_ACTIONS.PROMOTIONS_MANAGE)
  @ApiOperation({ summary: 'Aksiyani tahrirlash / to‘xtatish' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePromotionDto,
  ) {
    return this.admin.update(id, dto);
  }
}
