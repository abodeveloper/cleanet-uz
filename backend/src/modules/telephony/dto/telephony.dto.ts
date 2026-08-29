import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Saqlash muddati chegaralari.
 *
 * Pastki chegara — nizolar odatda bir oy ichida chiqadi, undan qisqasi
 * yozuvni foydasiz qiladi. Yuqori chegara — yozuv shaxsiy ma'lumot va
 * saqlash joyi platformaning xarajati; korxona uni cheksiz uzaytira olmaydi.
 */
export const MIN_RETENTION_DAYS = 30;
export const MAX_RETENTION_DAYS = 730;
import {
  CallDirection,
  CallStatus,
  TelephonyProviderKind,
} from '../../../common/enums';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class TelephonyCallsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CallDirection })
  @IsOptional()
  @IsEnum(CallDirection)
  direction?: CallDirection;

  @ApiPropertyOptional({ enum: CallStatus })
  @IsOptional()
  @IsEnum(CallStatus)
  status?: CallStatus;

  @ApiPropertyOptional({ description: 'Mijoz bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({
    description: 'Raqam yoki mijoz ismi bo‘yicha qidiruv',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Boshlanish sanasi (ISO)' })
  @IsOptional()
  @IsString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'Tugash sanasi (ISO)' })
  @IsOptional()
  @IsString()
  dateTo?: string;
}

export class UpdateTelephonySettingsDto {
  @ApiPropertyOptional({ enum: TelephonyProviderKind })
  @IsOptional()
  @IsEnum(TelephonyProviderKind)
  provider?: TelephonyProviderKind;

  @ApiPropertyOptional({ description: 'Provayder kabinetidagi API kalit' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  apiKey?: string;

  @ApiPropertyOptional({
    description: 'API secret. Bo‘sh yuborilsa avvalgisi saqlanib qoladi',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  apiSecret?: string;

  @ApiPropertyOptional({ description: 'Telefoniyani yoqish/o‘chirish' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description: `Suhbat yozuvlari necha kun saqlanadi (${MIN_RETENTION_DAYS}–${MAX_RETENTION_DAYS})`,
    minimum: MIN_RETENTION_DAYS,
    maximum: MAX_RETENTION_DAYS,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_RETENTION_DAYS)
  @Max(MAX_RETENTION_DAYS)
  recordingRetentionDays?: number;
}

/**
 * Import oynasining yuqori chegarasi. Provayder tarixi ham cheksiz emas,
 * bir so'rovda yillik tarixni tortish esa uzoq va foydasiz.
 */
export const MAX_IMPORT_DAYS = 180;

/** Sana berilmasa — oxirgi shuncha kun. */
export const DEFAULT_IMPORT_DAYS = 30;

export class ImportCallsDto {
  @ApiPropertyOptional({
    description: `Boshlanish sanasi (ISO). Berilmasa — oxirgi ${DEFAULT_IMPORT_DAYS} kun`,
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Tugash sanasi (ISO). Berilmasa — hozir',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class StartCallDto {
  @ApiProperty({ description: 'Chaqiriladigan raqam' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phoneNumber: string;

  @ApiPropertyOptional({ description: 'Qo‘ng‘iroq tegishli mijoz' })
  @IsOptional()
  @IsUUID()
  customerId?: string;
}
