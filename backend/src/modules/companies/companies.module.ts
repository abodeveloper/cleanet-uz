import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { AuthModule } from '../auth/auth.module';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Company, User]),
    AuthModule,
    TelegramBotModule,
    DomainAuditModule,
  ],
  controllers: [CompaniesController],
  providers: [CompaniesService],
  exports: [CompaniesService],
})
export class CompaniesModule {}
