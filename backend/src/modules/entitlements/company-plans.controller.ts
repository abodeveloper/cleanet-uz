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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { CompanyPlansService } from './company-plans.service';
import {
  CreatePlanDto,
  SetCompanyPlanDto,
  SetOverrideDto,
  UpdatePlanDto,
} from './dto/plans.dto';

/** Tariflar va korxonaga tarif berish — faqat super admin. */
@ApiTags('Entitlements')
@Controller('entitlements')
@Roles(UserRole.SUPER_ADMIN)
export class CompanyPlansController {
  constructor(private readonly plans: CompanyPlansService) {}

  @Get('plans')
  @ApiOperation({ summary: 'Tariflar (korxonalar soni bilan)' })
  list() {
    return this.plans.list();
  }

  @Post('plans')
  @ApiOperation({ summary: 'Tarif qo‘shish' })
  create(@Body() dto: CreatePlanDto, @CurrentUser() user: AuthUser) {
    return this.plans.create(dto, user);
  }

  @Patch('plans/:code')
  @ApiOperation({ summary: 'Tarifni tahrirlash' })
  update(
    @Param('code') code: string,
    @Body() dto: UpdatePlanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.plans.update(code, dto, user);
  }

  @Delete('plans/:code')
  @ApiOperation({
    summary:
      'Tarifni o‘chirish; korxonalari bo‘lsa — `moveTo` tarifga o‘tkazib',
  })
  remove(
    @Param('code') code: string,
    @CurrentUser() user: AuthUser,
    @Query('moveTo') moveTo?: string,
  ) {
    return this.plans.remove(code, user, moveTo || undefined);
  }

  @Patch('companies/:id/plan')
  @ApiOperation({ summary: 'Korxona tarifini o‘zgartirish' })
  setPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetCompanyPlanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.plans.setCompanyPlan(id, dto, user);
  }

  @Patch('companies/:id/overrides')
  @ApiOperation({
    summary: 'Korxonaga tarifdan tashqari berish / olib qo‘yish',
  })
  setOverride(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetOverrideDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.plans.setOverride(id, dto, user);
  }
}
