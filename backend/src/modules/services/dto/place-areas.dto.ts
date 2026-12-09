import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  FIELD_MODES,
  type FieldMode,
} from '../../../common/settings/field-rules';
import { PLACE_AREA_NAME_MAX } from '../../../common/settings/place-areas';

export class SavePlaceAreaDto {
  @ApiPropertyOptional({
    example: 'Rotor quritish',
    description: '«Umumiy» hududda e’tiborga olinmaydi',
  })
  @IsOptional()
  @IsString()
  @MaxLength(PLACE_AREA_NAME_MAX)
  name?: string;

  @ApiProperty({ enum: FIELD_MODES })
  @IsIn([...FIELD_MODES])
  mode: FieldMode;

  @ApiProperty({
    description:
      'Joylar sxemasi: qabul/quritish `{ rows, express }`, javon `{ mode, rows, columns }`',
  })
  @IsObject()
  layout: Record<string, unknown>;
}

export class LinePlacesDto {
  @ApiProperty({
    description:
      "Har bosqich: hudud id'si, `none` (so'ralmaydi) yoki `default`",
    example: { intake: 'default', drying: 'none' },
  })
  @IsObject()
  places: Record<string, string>;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Quritish vaqti, soat; null — korxona bo‘yicha',
  })
  // Korxona `drying_hours` bilan bir xil chegara: butun soat, 0–72.
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(72)
  dryingHours?: number | null;
}
