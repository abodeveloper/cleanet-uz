import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PRINT_LOCALES } from '../../../common/settings/print-locale';

/** Interfeys tillari chop etish tillari bilan bir xil ro'yxat. */
const LOCALES = PRINT_LOCALES;
const THEMES = ['light', 'dark', 'system'] as const;

export class UpdatePreferencesDto {
  @ApiPropertyOptional({ enum: LOCALES })
  @IsOptional()
  @IsIn(LOCALES)
  preferredLocale?: string;

  @ApiPropertyOptional({ enum: THEMES })
  @IsOptional()
  @IsIn(THEMES)
  themeMode?: string;
}
