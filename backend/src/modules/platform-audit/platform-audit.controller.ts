import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PlatformAuditQueryDto } from './dto/platform-audit-query.dto';
import { PlatformAuditService } from './platform-audit.service';

@ApiTags('Platforma')
@ApiBearerAuth()
@Controller('platform/audit')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class PlatformAuditController {
  constructor(private readonly audit: PlatformAuditService) {}

  @Get()
  @ApiOperation({ summary: 'Platforma nazorat jurnali (super admin)' })
  findAll(@Query() query: PlatformAuditQueryDto) {
    return this.audit.findPaginated(query);
  }
}
