import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';

export const WORKSHOP_LOCATION_SECTIONS = [
  'drying',
  'packaging_rack',
  'intake',
] as const;

export type WorkshopLocationSection =
  (typeof WORKSHOP_LOCATION_SECTIONS)[number];

/**
 * Sex joylaridagi zaxira — quritish / qadoqlash javoni / sexdagi joy.
 * Ombor «Omborda» bo‘limining jufti: ish navbati emas, turgan buyumlar.
 */
export class WorkshopLocationsQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({
    enum: WORKSHOP_LOCATION_SECTIONS,
    description: 'Bo‘lim: quritish, qadoqlash javoni yoki tsexdagi qabul joyi',
  })
  @IsOptional()
  @IsIn([...WORKSHOP_LOCATION_SECTIONS])
  section?: WorkshopLocationSection;

  @ApiPropertyOptional({
    description: 'Joy kodi (A, A1 …). Bo‘sh = barcha joylar',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  slot?: string;

  @ApiPropertyOptional({
    description:
      'Joy hududi (quritish / javon). Bo‘sh = barcha hududlar; `default` — «Umumiy»',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @ApiPropertyOptional({
    description:
      'Yuvish bo‘limi id yoki `none` (bo‘limsiz). Bo‘sh = barcha bo‘limlar',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  washLine?: string;
}
