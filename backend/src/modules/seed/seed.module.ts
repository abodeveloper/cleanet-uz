import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { CommonModule } from '../../common/common.module';
import { AuthModule } from '../auth/auth.module';
import { PayrollModule } from '../payroll/payroll.module';
import { SeedService } from './seed.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Company,
      User,
      Service,
      Customer,
      PayrollSettings,
      CompensationPlan,
      PayrollAdjustment,
      Order,
      OrderItem,
      OrderItemWorkLog,
      Expense,
      EmployeePayment,
    ]),
    AuthModule,
    // Buyurtma raqami — umumiy ketma-ketlik servisi orqali (o'zimiz
    // sanasak haqiqiy buyurtma bilan to'qnashardi).
    CommonModule,
    // Demo mukofot/jarima servis orqali yoziladi — chiqim, to'lov va
    // defter yozuvlari bilan birga.
    PayrollModule,
  ],
  providers: [SeedService],
})
export class SeedModule {}
