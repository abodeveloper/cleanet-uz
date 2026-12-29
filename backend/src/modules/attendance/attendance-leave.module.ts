import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { AttendanceLeave } from '../../entities/attendance-leave.entity';
import { PayrollModule } from '../payroll/payroll.module';
import { AttendanceLeaveController } from './attendance-leave.controller';
import { AttendanceLeaveService } from './attendance-leave.service';
import { AttendanceModule } from './attendance.module';

/**
 * Ta'til — davomat va ish haqini ulaydigan ALOHIDA modul: `AttendanceModule`
 * ish haqi modulini import qilsa, `OrdersModule` orqali aylana bo'lardi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([AttendanceLeave]),
    AttendanceModule,
    PayrollModule,
    DomainAuditModule,
  ],
  controllers: [AttendanceLeaveController],
  providers: [AttendanceLeaveService],
})
export class AttendanceLeaveModule {}
