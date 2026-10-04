import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

/** Kassadan kassaga (yoki bankka) pul topshirish. */
export class CreateMoneyTransferDto {
  @ApiProperty({ description: 'Qaysi kassadan' })
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  fromPlaceId!: string;

  @ApiProperty({ description: 'Qaysi kassaga' })
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  toPlaceId!: string;

  @ApiProperty({ example: 500000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(1, { message: "Summa musbat bo'lishi kerak" })
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectMoneyTransferDto {
  @ApiPropertyOptional({ description: 'Rad etish sababi' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class MoneyTransfersQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'history'] })
  @IsOptional()
  @IsIn(['pending', 'history'])
  scope?: 'pending' | 'history';
}

/** Karta: nomi («Humo •1234»), egasi (ixtiyoriy), arxiv. */
export class SaveCardDto {
  @ApiProperty({ example: 'Humo •1234' })
  @IsString()
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ description: 'Karta kimning qo‘lida (ixtiyoriy)' })
  @IsOptional()
  @IsUUID('4', { message: 'Xodim noto‘g‘ri' })
  userId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

/** Boshlang'ich qoldiq (0 — olib tashlash). */
export class SetOpeningDto {
  @ApiProperty({ example: 1500000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0)
  amount!: number;
}

/** Click → bank tushumi: bankka tushgan summa va ushlangan komissiya. */
export class ClickSettlementDto {
  @ApiProperty({ description: 'Bankka tushgan summa', example: 980000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0)
  received!: number;

  @ApiPropertyOptional({ description: 'Click ushlagan komissiya', example: 20000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: "Komissiya raqam bo'lishi kerak" })
  @Min(0)
  fee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
