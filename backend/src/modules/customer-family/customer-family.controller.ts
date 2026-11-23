import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { TenantService } from '../../common/services/tenant.service';
import { CustomerFamilyService } from './customer-family.service';

class AddFamilyMemberDto {
  @IsString()
  @MaxLength(30)
  phone: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  note?: string;
}

/** Mijoz kartasidagi «Oila a'zolari» — kim Kabinetdan kuzatadi. */
@ApiTags('Mijozlar')
@ApiBearerAuth()
@Controller('customers/:id/family')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class CustomerFamilyController {
  constructor(
    private readonly family: CustomerFamilyService,
    private readonly tenant: TenantService,
  ) {}

  @Get()
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  list(@Param('id', ParseUUIDPipe) id: string) {
    return this.family.listForStaff(this.tenant.requireCompanyId(), id);
  }

  @Post()
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  add(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddFamilyMemberDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.family.addByStaff(
      this.tenant.requireCompanyId(),
      id,
      dto,
      user,
    );
  }

  @Delete(':linkId')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('linkId', ParseUUIDPipe) linkId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.family.removeByStaff(
      this.tenant.requireCompanyId(),
      id,
      linkId,
      user,
    );
  }
}
