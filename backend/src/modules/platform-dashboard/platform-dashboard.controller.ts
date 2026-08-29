import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { PlatformDashboardQueryDto } from './dto/platform-dashboard-query.dto';
import { PlatformDashboardService } from './platform-dashboard.service';

@ApiTags('Platforma dashboard')
@ApiBearerAuth()
@Controller('platform/dashboard')
export class PlatformDashboardController {
  constructor(private readonly dashboard: PlatformDashboardService) {}

  @Get()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Platforma bosh sahifasi — SaaS agregat statistikasi',
  })
  get(@Query() query: PlatformDashboardQueryDto) {
    return this.dashboard.getDashboard(query.period ?? '30');
  }
}
