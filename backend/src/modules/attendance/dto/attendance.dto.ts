import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { ATTENDANCE_ABSENCE_KINDS } from '../../../common/settings/attendance-rules';

const WORK_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Davomat sozlamasi. Qoidalar servisda tozalanadi (`resolveAttendanceRules`). */
export class UpdateAttendanceSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description: 'Usullar, ish jadvali, kechikishga ruxsat, sex joyi',
  })
  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;
}

export class AttendanceDateQueryDto {
  @ApiPropertyOptional({ description: 'Biznes kuni, YYYY-MM-DD (odatiy — bugun)' })
  @IsOptional()
  @Matches(WORK_DATE)
  date?: string;
}

export class AttendanceHistoryQueryDto {
  @ApiProperty()
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(WORK_DATE)
  date: string;
}

export class AttendanceRangeQueryDto {
  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(WORK_DATE)
  from: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(WORK_DATE)
  to: string;
}

/**
 * Rahbar yozuvni qo'lda kiritadi yoki tuzatadi. Vaqtlar — kun boshidan
 * daqiqa (Toshkent vaqti); ketish kelishdan oldin bo'lsa ertasi kun
 * sanaladi (tungi smena). Sabab MAJBURIY — qo'lda yozilgan har yozuv
 * nimaga asoslanganini aytishi kerak.
 */
export class UpsertAttendanceRecordDto {
  @ApiProperty()
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(WORK_DATE)
  workDate: string;

  @ApiPropertyOptional({ description: 'Kelgan vaqt — kun boshidan daqiqa' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1439)
  checkInMinute?: number | null;

  @ApiPropertyOptional({ description: 'Ketgan vaqt — kun boshidan daqiqa' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1439)
  checkOutMinute?: number | null;

  @ApiPropertyOptional({ enum: ATTENDANCE_ABSENCE_KINDS })
  @IsOptional()
  @IsIn([...ATTENDANCE_ABSENCE_KINDS])
  absenceKind?: (typeof ATTENDANCE_ABSENCE_KINDS)[number] | null;

  @ApiProperty({ description: 'Sabab' })
  @IsString()
  @Length(3, 500)
  note: string;
}

export class ReviewAttendanceDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision: 'approve' | 'reject';
}

export class UpdateAttendanceScheduleDto {
  @ApiPropertyOptional({
    description: 'Shaxsiy jadval; bo‘sh obyekt yoki null — korxona jadvali',
  })
  @IsOptional()
  @IsObject()
  schedule?: Record<string, unknown> | null;
}

export class CreateAttendanceKioskDto {
  @ApiProperty({ description: 'Qurilma nomi (masalan «Sex eshigi»)' })
  @IsString()
  @Length(2, 80)
  name: string;
}

export class KioskPairDto {
  @ApiProperty({ description: 'Ulash kodi (masalan K7QM-3XPA)' })
  @IsString()
  @Length(8, 12)
  code: string;
}

export class KioskConfirmDto {
  @ApiProperty()
  @IsUUID()
  ticket: string;

  /**
   * E'TIBORGA OLINMAYDI — yo'nalishni server bazadan o'zi aniqlaydi
   * (`nextDirection`). Maydon eski qurilma sahifalari yuborgani uchun
   * qoldi: o'chirilsa so'rov «maydon ortiqcha» bo'lib rad etilardi.
   */
  @ApiPropertyOptional({ enum: ['in', 'out'], deprecated: true })
  @IsOptional()
  @IsIn(['in', 'out'])
  direction?: 'in' | 'out';
}
