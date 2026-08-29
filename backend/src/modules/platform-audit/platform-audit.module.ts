import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { PlatformAuditController } from './platform-audit.controller';
import { PlatformAuditService } from './platform-audit.service';

@Module({
  imports: [TypeOrmModule.forFeature([DomainAuditLog, Company])],
  controllers: [PlatformAuditController],
  providers: [PlatformAuditService],
})
export class PlatformAuditModule {}
