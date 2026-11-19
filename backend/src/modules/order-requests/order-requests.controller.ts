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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  OrderRequestOutcomeDto,
  OrderRequestPhoneDto,
  OrderRequestsQueryDto,
} from './dto/order-request.dto';
import { OrderRequestsService } from './order-requests.service';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

/** Qo'ng'iroq qilib buyurtma ochadiganlar — qo'ng'iroqlar bo'limi bilan bir xil. */
const HANDLERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

@ApiTags('Murojaatlar')
@ApiBearerAuth()
@Controller('order-requests')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class OrderRequestsController {
  constructor(private readonly service: OrderRequestsService) {}

  @Get()
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Botdan kelgan buyurtma so'rovlari" })
  list(@Query() query: OrderRequestsQueryDto) {
    return this.service.list(query);
  }

  @Get('counts')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Yangi va ko'rib chiqilgan so'rovlar soni" })
  counts() {
    return this.service.counts();
  }

  @Get('customer/:customerId')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Odamning hamma murojaati (mijoz kartasi)' })
  forCustomer(@Param('customerId', ParseUUIDPipe) customerId: string) {
    return this.service.forCustomer(customerId);
  }

  @Get('source-counts')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Manba bo‘yicha soni (bot, javobsiz, operator, reja)' })
  sourceCounts(@Query('view') view?: string) {
    return this.service.sourceCounts(view === 'closed' ? 'closed' : 'open');
  }

  @Get(':id')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Bitta so'rov — buyurtma formasidagi ma'lumotnoma" })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post(':id/calling')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "«Hozir qo'ng'iroq qilyapman» belgisi" })
  calling(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.markCalling(id, user);
  }

  @Delete(':id/calling')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary:
      "Qo'ng'iroq natijasiz tugadi — «qo'ng'iroq qilyapti» belgisini olish",
  })
  releaseCalling(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.releaseCalling(id, user);
  }

  @Post(':id/outcome')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "Qo'ng'iroq natijasi" })
  outcome(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestOutcomeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.outcome(id, dto, user);
  }

  @Post(':id/phone')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Telefonsiz murojaatga (Instagram) raqam yozish' })
  attachPhone(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestPhoneDto,
  ) {
    return this.service.attachPhone(id, dto.phone);
  }

  @Patch(':id/unblock')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Soxta deb belgilangan chatdan to'siqni olib tashlash",
  })
  unblock(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.unblock(id);
  }
}
