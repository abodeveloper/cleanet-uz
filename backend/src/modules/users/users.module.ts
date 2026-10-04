import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../entities/user.entity';
import { Company } from '../../entities/company.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { SecurityAuditModule } from '../../common/services/security-audit.module';
import { AuthModule } from '../auth/auth.module';
import { PayrollModule } from '../payroll/payroll.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { EmploymentService } from './employment.service';
import { EmploymentPeriod } from '../../entities/employment-period.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Company, CompensationPlan, EmploymentPeriod]),
    AuthModule,
    SecurityAuditModule,
    // Rol o'zgarishi ish tariflarini o'chirib yuborishi mumkin — o'shanda
    // to'lanmagan haq hisobga yozilishi kerak (`settleUnpaidWorkPay`).
    // Aylanma bog'lanish yo'q: PayrollModule UsersModule ni import
    // qilmaydi (u `User` ni to'g'ridan-to'g'ri repozitoriy sifatida oladi).
    PayrollModule,
  ],
  controllers: [UsersController],
  providers: [UsersService, EmploymentService],
  exports: [UsersService, EmploymentService],
})
export class UsersModule {}
