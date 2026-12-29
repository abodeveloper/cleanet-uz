import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  ATTENDANCE_LEAVE_KINDS,
  type AttendanceLeaveKind,
} from '../../../common/settings/attendance-leave';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class LeaveListQueryDto {
  @ApiProperty()
  @IsUUID()
  userId: string;
}

export class LeavePreviewDto {
  @ApiProperty()
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'Birinchi kun, YYYY-MM-DD' })
  @Matches(DAY)
  from: string;

  @ApiProperty({ description: 'Oxirgi kun, YYYY-MM-DD' })
  @Matches(DAY)
  to: string;

  @ApiPropertyOptional({ description: 'O‘zgartirilayotgan ta’til' })
  @IsOptional()
  @IsUUID()
  leaveId?: string;
}

export class SaveLeaveDto {
  @ApiProperty({ enum: ATTENDANCE_LEAVE_KINDS })
  @IsIn([...ATTENDANCE_LEAVE_KINDS])
  kind: AttendanceLeaveKind;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(DAY)
  from: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(DAY)
  to: string;

  /** Kunlik haqi bor xodimda MAJBURIY — odatiy javob yo'q (servis tekshiradi). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  paid?: boolean | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

export class CreateLeaveDto extends SaveLeaveDto {
  @ApiProperty()
  @IsUUID()
  userId: string;
}
