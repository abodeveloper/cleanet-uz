import { CustomerBotHealer } from './customer-bot-healer';
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAuditModule } from '../../common/services/security-audit.module';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { AuthModule } from '../auth/auth.module';
import { FaceAuthModule } from '../face-auth/face-auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';

@Module({
  imports: [
    SecurityAuditModule,
    TypeOrmModule.forFeature([Company, User]),
    forwardRef(() => AuthModule),
    forwardRef(() => TelegramBotModule),
    PlatformSettingsModule,
    DomainAuditModule,
    NotificationsModule,
    FaceAuthModule,
  ],
  controllers: [CompaniesController],
  providers: [CompaniesService, CustomerBotHealer],
  exports: [CompaniesService],
})
export class CompaniesModule {}
