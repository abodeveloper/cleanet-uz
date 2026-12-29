import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { AttendanceLeaveService } from './attendance-leave.service';
import {
  CreateLeaveDto,
  LeaveListQueryDto,
  LeavePreviewDto,
  SaveLeaveDto,
} from './dto/attendance-leave.dto';

/** Ta'til va sababli kunlar. Yozish — davomatni tuzatish huquqi bilan bir xil. */
@ApiTags('Davomat')
@ApiBearerAuth()
@Controller('attendance/leaves')
@UseGuards(RolesGuard, ActionPermissionGuard)
@Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
export class AttendanceLeaveController {
  constructor(private readonly leaves: AttendanceLeaveService) {}

  @Get()
  @ApiOperation({ summary: 'Xodimning ta’tillari' })
  list(@CurrentUser() user: AuthUser, @Query() q: LeaveListQueryDto) {
    return this.leaves.list(user, q.userId);
  }

  @Post('preview')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @ApiOperation({ summary: 'Saqlashdan oldin: necha kun, qancha haq' })
  preview(@CurrentUser() user: AuthUser, @Body() dto: LeavePreviewDto) {
    return this.leaves.preview(user, dto);
  }

  @Post()
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @ApiOperation({ summary: 'Ta’til yozish' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeaveDto) {
    return this.leaves.create(user, dto);
  }

  @Put(':id')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @ApiOperation({
    summary: 'Ta’tilni o‘zgartirish (erta qaytsa — oxirgi kuni)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveLeaveDto,
  ) {
    return this.leaves.update(user, id, dto);
  }

  @Delete(':id')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @ApiOperation({ summary: 'Ta’tilni bekor qilish' })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leaves.cancel(user, id);
  }
}
