import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

const LOCALES = ['uz-Latn', 'uz-Cyrl', 'ru', 'en'] as const;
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
