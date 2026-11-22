import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { UserRole } from '../../common/enums';
import { DateRangeQueryDto } from '../../common/dto/date-range-query.dto';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import {
  AssignComplaintDto,
  QualityComplaintsQueryDto,
  ReopenComplaintDto,
  ResolveComplaintDto,
} from './dto/quality-complaint.dto';
import { QualityComplaintsService } from './quality-complaints.service';

/**
 * Sifat shikoyatlari — ko'rish operator, rahbar va menejer; mas'ul berish
 * va yechim — rahbar va menejer (menejer `MANAGER_CUSTOMERS` bilan).
 */
@ApiTags('Sifat shikoyatlari')
@ApiBearerAuth()
@Controller('quality-complaints')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class QualityComplaintsController {
  constructor(private readonly service: QualityComplaintsService) {}

  @Get()
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Shikoyatlar ro‘yxati' })
  list(@Query() q: QualityComplaintsQueryDto) {
    return this.service.list(q.status ?? 'open');
  }

  @Get('counts')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  counts() {
    return this.service.counts();
  }

  @Get('stats')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Sifat natijalari: mamnunlik, sabablar, xodimlar' })
  stats(@Query() q: DateRangeQueryDto) {
    return this.service.stats(q);
  }

  @Get('by-order/:orderId')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  byOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.service.findByOrder(orderId);
  }

  @Get(':id')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post(':id/assign')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Shikoyatni olish yoki xodimga berish' })
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignComplaintDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.assign(id, dto.ownerId ?? null, user);
  }

  @Post(':id/resolve')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Shikoyatni yechim bilan yopish' })
  resolve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveComplaintDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.resolve(id, dto, user);
  }

  @Post(':id/reopen')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yopilgan shikoyatni qayta ochish' })
  reopen(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReopenComplaintDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reopen(id, dto.note, user);
  }
}
