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
  HandoverOkDto,
  OpenStaffComplaintDto,
  QualityComplaintsQueryDto,
  ReopenComplaintDto,
  ResolveComplaintDto,
} from './dto/quality-complaint.dto';
import { QualityComplaintsService } from './quality-complaints.service';

const STAFF_ROLES = [
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.CASHIER,
  UserRole.OPERATOR,
  UserRole.MANAGER,
  UserRole.COMPANY_ADMIN,
];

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
  // Kimning ishiga shikoyat tushgani bor — operatorga ochilmaydi (2026-12-23).
  @Roles(UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Sifat natijalari: mamnunlik, sabablar, xodimlar' })
  stats(@Query() q: DateRangeQueryDto) {
    return this.service.stats(q);
  }

  @Get('by-order/:orderId')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  byOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.service.findByOrder(orderId);
  }

  /**
   * Topshirishda «Mijoz e'tiroz bildirdi» (haydovchi, usta, sexdan beruvchi)
   * yoki operator «Shikoyatni qayd etish». Huquq servisda: haydovchi va usta
   * faqat o'z buyurtmasida, qo'lda qayd — faqat ofis.
   */
  @Post('staff')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...STAFF_ROLES)
  @ApiOperation({ summary: 'Xodim mijoz shikoyatini qayd etadi' })
  openStaff(@Body() dto: OpenStaffComplaintDto, @CurrentUser() user: AuthUser) {
    return this.service.openFromStaff(
      {
        orderId: dto.orderId,
        kind: dto.kind,
        reason: dto.reason ?? null,
        note: dto.note ?? null,
        itemIds: dto.itemIds ?? [],
      },
      user,
    );
  }

  /** Topshirishda «Hammasi joyida» — belgi, hech narsani yopmaydi. */
  @Post('handover-ok')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...STAFF_ROLES)
  handoverOk(@Body() dto: HandoverOkDto, @CurrentUser() user: AuthUser) {
    return this.service.handoverOk(dto.orderId, user);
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
