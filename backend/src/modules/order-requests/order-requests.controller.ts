import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
  OrderRequestsQueryDto,
  RejectOrderRequestDto,
} from './dto/order-request.dto';
import { OrderRequestsService } from './order-requests.service';

/** Qo'ng'iroq qilib buyurtma ochadiganlar — qo'ng'iroqlar bo'limi bilan bir xil. */
const HANDLERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

@ApiTags("Botdan so'rovlar")
@ApiBearerAuth()
@Controller('order-requests')
@UseGuards(RolesGuard)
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

  @Patch(':id/reject')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: "So'rovni rad etish (sabab majburiy)" })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectOrderRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reject(id, dto, user);
  }
}
