import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { CompanyRuleSection } from '../../entities/company-rule-section.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RulesController } from './rules.controller';
import { RulesService } from './rules.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CompanyRuleSection, Company]),
    DomainAuditModule,
    NotificationsModule,
  ],
  controllers: [RulesController],
  // AI yordamchi ham shu servisdan o'qiydi (korxona qoidalari — bilim
  // bazasining uchinchi qatlami).
  providers: [RulesService],
  exports: [RulesService],
})
export class RulesModule {}
