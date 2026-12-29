import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { AttendanceChallenge } from '../../entities/attendance-challenge.entity';
import { AttendanceEvent } from '../../entities/attendance-event.entity';
import { AttendanceKiosk } from '../../entities/attendance-kiosk.entity';
import { AttendancePhoto } from '../../entities/attendance-photo.entity';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { Company } from '../../entities/company.entity';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { User } from '../../entities/user.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { FaceAuthModule } from '../face-auth/face-auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AttendanceNotifier } from './attendance-notifier.service';
import { AttendanceKioskController } from './attendance-kiosk.controller';
import { AttendanceKioskService } from './attendance-kiosk.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

/**
 * Davomat. Yuz tekshiruvi `face-auth` dan olinadi (bitta model, bitta
 * kiritilgan yuz) — bu modul faqat QACHON va QAYERDA ni biladi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AttendanceRecord,
      AttendanceChallenge,
      AttendanceKiosk,
      AttendancePhoto,
      AttendanceEvent,
      NotificationReminder,
      User,
      Company,
      EmploymentPeriod,
    ]),
    FaceAuthModule,
    NotificationsModule,
    DomainAuditModule,
  ],
  controllers: [AttendanceController, AttendanceKioskController],
  providers: [AttendanceService, AttendanceKioskService, AttendanceNotifier],
  exports: [AttendanceService, AttendanceNotifier],
})
export class AttendanceModule {}
