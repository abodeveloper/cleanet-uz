import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { DomainAuditService } from './domain-audit.service';

/** Domain (sozlamalar/mijoz) audit jurnali. */
@Module({
  imports: [TypeOrmModule.forFeature([DomainAuditLog])],
  providers: [DomainAuditService],
  exports: [DomainAuditService],
})
export class DomainAuditModule {}
