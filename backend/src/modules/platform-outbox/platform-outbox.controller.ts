import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  PlatformOutboxQueryDto,
  RetryOutboxDto,
} from './dto/platform-outbox-query.dto';
import { PlatformOutboxService } from './platform-outbox.service';

@ApiTags('Platforma')
@ApiBearerAuth()
@Controller('platform/outbox')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class PlatformOutboxController {
  constructor(private readonly outbox: PlatformOutboxService) {}

  @Get('health')
  @ApiOperation({ summary: 'Navbat holati (super admin)' })
  health() {
    return this.outbox.health();
  }

  @Get()
  @ApiOperation({ summary: 'Bajarilmagan navbat qatorlari (super admin)' })
  findUnresolved(@Query() query: PlatformOutboxQueryDto) {
    return this.outbox.findUnresolved(query);
  }

  @Post('retry')
  @ApiOperation({ summary: 'Qayta urinishga qo‘yish (super admin)' })
  retry(@Body() dto: RetryOutboxDto) {
    return this.outbox.retry(dto.ids);
  }
}
