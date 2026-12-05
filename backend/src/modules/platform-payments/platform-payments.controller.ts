import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PlatformPaymentsQueryDto } from './dto/platform-payments-query.dto';
import { PlatformPaymentsService } from './platform-payments.service';

@ApiTags('Platforma')
@ApiBearerAuth()
@Controller('platform/payments')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class PlatformPaymentsController {
  constructor(private readonly payments: PlatformPaymentsService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Kelgan pul jamlanmasi: obuna va SMS (super admin)',
  })
  summary(@Query() query: PlatformPaymentsQueryDto) {
    return this.payments.getSummary(query);
  }

  @Get()
  @ApiOperation({ summary: 'Kelgan pul ro‘yxati: obuna va SMS (super admin)' })
  findAll(@Query() query: PlatformPaymentsQueryDto) {
    return this.payments.findPaginated(query);
  }
}
