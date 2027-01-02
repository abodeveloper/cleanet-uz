import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

/** QQS stavkalari: 0 — QQS'siz, 12 — oddiy stavka. */
export const RAHMAT_VAT_RATES = [0, 12] as const;

export class UpdateCompanyRahmatSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  applicationId?: string;

  /** Bo'sh — o'zgartirmaslik (saqlangan kalit ekranga qaytmaydi). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  secretKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  storeId?: string;

  @ApiPropertyOptional({ description: 'MXIK (IKPU) — 17 raqam' })
  @IsOptional()
  @IsString()
  @Matches(/^\s*(\d{17})?\s*$/, { message: 'MXIK kodi 17 ta raqamdan iborat' })
  mxik?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\s*\d{0,20}\s*$/, {
    message: 'Qadoq kodi faqat raqamlardan iborat',
  })
  packageCode?: string;

  @ApiPropertyOptional({ enum: RAHMAT_VAT_RATES })
  @IsOptional()
  @IsIn(RAHMAT_VAT_RATES, { message: 'QQS stavkasi 0 yoki 12 foiz bo‘ladi' })
  vatPercent?: number;
}
