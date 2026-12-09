import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNumber,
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
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  @Min(0)
  @Max(168)
  dryingHours?: number | null;
}
