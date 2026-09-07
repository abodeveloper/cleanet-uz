import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  CreateExpenseDto,
  ExpensesListQueryDto,
  ExpensesSummaryQueryDto,
  RejectExpenseDto,
  UpdateExpenseDto,
} from './dto/expense.dto';
import { ExpensesService } from './expenses.service';

const ALL_COMPANY_ROLES = [
  UserRole.COMPANY_ADMIN,
  UserRole.CASHIER,
  UserRole.OPERATOR,
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];

@ApiTags('Chiqimlar')
@ApiBearerAuth()
@Controller('expenses')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Post()
  @Roles(...ALL_COMPANY_ROLES)
  @ApiOperation({ summary: "Chiqim qo'shish" })
  create(@Body() dto: CreateExpenseDto, @CurrentUser() user: AuthUser) {
    return this.expensesService.create(dto, user);
  }

  @Get()
  @Roles(...ALL_COMPANY_ROLES)
  @ApiOperation({ summary: "Chiqimlar ro'yxati (field rollar faqat o'ziniki)" })
  list(@Query() query: ExpensesListQueryDto, @CurrentUser() user: AuthUser) {
    return this.expensesService.list(query, user);
  }

  @Get('summary')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Chiqim jamlanmasi (sana oralig‘i bo‘yicha)' })
  summary(@Query() query: ExpensesSummaryQueryDto) {
    return this.expensesService.getSummary(query);
  }

  @Get('pending/count')
  @RequiresAction(COMPANY_ACTIONS.EXPENSE_APPROVE)
  @ApiOperation({ summary: 'Tasdiq kutayotgan chiqimlar soni (sidebar badge)' })
  pendingCount() {
    return this.expensesService.pendingCount();
  }

  @Get('payers')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.OPERATOR)
  @ApiOperation({ summary: "Xodim to'lagan chiqim uchun to'lovchi tanlash" })
  listPayers() {
    return this.expensesService.listPayers();
  }

  @Patch(':id')
  @Roles(...ALL_COMPANY_ROLES)
  @ApiOperation({ summary: 'Chiqimni tahrirlash' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(...ALL_COMPANY_ROLES)
  @ApiOperation({ summary: "Chiqimni o'chirish" })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.expensesService.remove(id, user);
  }

  @Patch(':id/approve')
  @RequiresAction(COMPANY_ACTIONS.EXPENSE_APPROVE)
  @ApiOperation({ summary: 'Chiqimni tasdiqlash (sozlanadigan amal)' })
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.expensesService.approve(id, user);
  }

  @Patch(':id/reject')
  @RequiresAction(COMPANY_ACTIONS.EXPENSE_APPROVE)
  @ApiOperation({ summary: 'Chiqimni rad etish (sozlanadigan amal)' })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectExpenseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.reject(id, dto, user);
  }
}
