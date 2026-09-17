import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../entities/user.entity';
import { Company } from '../../entities/company.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { SecurityAuditModule } from '../../common/services/security-audit.module';
import { AuthModule } from '../auth/auth.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Company, CompensationPlan]),
    AuthModule,
    SecurityAuditModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
