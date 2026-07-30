import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import { SecurityAuditQueryDto } from './dto/security-audit-query.dto';

/** Eski yo‘l — yangi /audit/security ga o‘xshash. */
@ApiTags('Xavfsizlik auditi')
@ApiBearerAuth()
@Controller('security')
export class SecurityAuditController {
  constructor(private readonly securityAudit: SecurityAuditService) {}

  @Get('audit')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Xavfsizlik auditi jurnali (login, parol, xodimlar)',
  })
  async getAudit(@Query() query: SecurityAuditQueryDto) {
    const result = await this.securityAudit.findPaginated(query);
    return {
      ...result,
      data: result.data.map((r) => ({
        id: r.id,
        event: r.event,
        success: r.success,
        actorId: r.actorId,
        actorName: r.actor?.fullName ?? null,
        actorRole: r.actorRole,
        phoneAttempt: r.phoneAttempt,
        targetUserId: r.targetUserId,
        targetUserName: r.targetUser?.fullName ?? null,
        ipAddress: r.ipAddress,
        userAgent: r.userAgent,
        metadata: r.metadata,
        createdAt: r.createdAt,
      })),
    };
  }
}
