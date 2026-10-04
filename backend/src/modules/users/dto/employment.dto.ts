import { IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_KEY_MESSAGE = 'Sana YYYY-MM-DD shaklida bo‘lsin';

/** «Ishdan bo'shatish» — ochiq davrni yopadi va xodimni bloklaydi. */
export class TerminateEmploymentDto {
  @ApiProperty({ description: 'Oxirgi ish kuni (YYYY-MM-DD), o‘zi ham kiradi' })
  @Matches(DAY_KEY, { message: DAY_KEY_MESSAGE })
  endedOn: string;

  @ApiPropertyOptional({ description: 'Sabab — ixtiyoriy' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/** «Qayta ishga olish» — YANGI davr ochadi, oradagi kunlar to'lanmaydi. */
export class RehireDto {
  @ApiProperty({ description: 'Qayta ishga kirgan kun (YYYY-MM-DD)' })
  @Matches(DAY_KEY, { message: DAY_KEY_MESSAGE })
  startedOn: string;
}

/**
 * Davr sanalarini TUZATISH (kiritishdagi xato). `endedOn: null` —
 * oxirgi davrni qayta ochish, ya'ni xato bo'shatishni bekor qilish.
 */
export class UpdateEmploymentPeriodDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(DAY_KEY, { message: DAY_KEY_MESSAGE })
  startedOn?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(DAY_KEY, { message: DAY_KEY_MESSAGE })
  endedOn?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  endReason?: string | null;
}
