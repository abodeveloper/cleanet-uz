import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/** Inkassatsiya — kassadan naqdni bank/seyfga o'tkazish. */
export class EncashmentDto {
  @ApiProperty({ description: 'Inkassatsiya summasi (so\'m)', example: 500000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(1, { message: "Summa musbat bo'lishi kerak" })
  amount!: number;

  @ApiPropertyOptional({ description: 'Izoh (kim oldi, qayerga)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
