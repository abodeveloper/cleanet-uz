import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { SecurityAuditQueryDto } from './dto/security-audit-query.dto';
import { OrderActivityAuditQueryDto } from './dto/order-activity-audit-query.dto';
import { DomainAuditQueryDto } from './dto/domain-audit-query.dto';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(
    private readonly securityAudit: SecurityAuditService,
    private readonly orderActivity: OrderActivityLogService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  @Get('security')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Xavfsizlik auditi jurnali (login, parol, xodimlar)',
  })
  async getSecurityAudit(@Query() query: SecurityAuditQueryDto) {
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

  @Get('orders')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Buyurtma activity auditi (kim, qachon, nima)' })
  async getOrderAudit(@Query() query: OrderActivityAuditQueryDto) {
    const result = await this.orderActivity.findPaginated(query);
    return {
      ...result,
      data: result.data.map((r) => ({
        id: r.id,
        orderId: r.orderId,
        orderNumber: r.order?.orderNumber ?? null,
        orderItemId: r.orderItemId,
        shortId: r.shortId,
        activityType: r.activityType,
        fromStatus: r.fromStatus,
        toStatus: r.toStatus,
        performedById: r.performedById,
        performedByName: r.performedBy?.fullName ?? null,
        performedByRole: r.performedByRole,
        metadata: r.metadata,
        // IP/qurilma faqat shu admin sahifasida — buyurtma tafsiloti
        // hamma rolga ochiq, u yerda ko'rsatilmaydi.
        ipAddress: r.ipAddress,
        userAgent: r.userAgent,
        createdAt: r.createdAt,
      })),
    };
  }

  @Get('domain')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Domain audit (sozlamalar, xizmatlar, tarif, mijozlar)',
  })
  async getDomainAudit(@Query() query: DomainAuditQueryDto) {
    const result = await this.domainAudit.findPaginated(query);
    return {
      ...result,
      data: result.data.map((r) => ({
        id: r.id,
        entityType: r.entityType,
        entityId: r.entityId,
        action: r.action,
        actorId: r.actorId,
        // Ism xom ustundan keladi (yuqoridagi izohga qarang) — `actor`
        // munosabati ataylab yuklanmaydi.
        actorName:
          (r as typeof r & { actorName?: string | null }).actorName ?? null,
        actorRole: r.actorRole,
        note: r.note,
        snapshot: r.snapshot,
        createdAt: r.createdAt,
      })),
    };
  }
}
