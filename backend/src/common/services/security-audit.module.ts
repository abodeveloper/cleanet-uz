import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { SecurityAuditLog } from '../../entities/security-audit-log.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { SecurityAuditService } from './security-audit.service';
import { OrderActivityLogService } from './order-activity-log.service';
import { DomainAuditService } from './domain-audit.service';
import { SecurityAlertService } from './security-alert.service';
import { AuditRetentionService } from './audit-retention.service';
import { SecurityAuditController } from '../../modules/security/security-audit.controller';
import { AuditController } from '../../modules/security/audit.controller';
import { NotificationsModule } from '../../modules/notifications/notifications.module';

/** Xavfsizlik + buyurtma + domain audit API + retention. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Company,
      SecurityAuditLog,
      OrderActivityLog,
      EventOutbox,
      DomainAuditLog,
      FinancialAuditLog,
    ]),
    forwardRef(() => NotificationsModule),
  ],
  controllers: [SecurityAuditController, AuditController],
  providers: [
    SecurityAuditService,
    OrderActivityLogService,
    DomainAuditService,
    SecurityAlertService,
    AuditRetentionService,
  ],
  exports: [
    SecurityAuditService,
    OrderActivityLogService,
    DomainAuditService,
    SecurityAlertService,
  ],
})
export class SecurityAuditModule {}
