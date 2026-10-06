import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class SaveCashCloseDto {
  @ApiProperty({
    description: 'Biznes kuni (YYYY-MM-DD)',
    example: '2026-07-18',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: "Sana YYYY-MM-DD formatida bo'lishi kerak",
  })
  date!: string;

  @ApiPropertyOptional({ description: 'Qaysi kassa. Berilmasa — so‘rovchining o‘z kassasi.' })
  @IsOptional()
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  placeId?: string;

  @ApiProperty({
    description: 'Kassada sanab topilgan naqd',
    example: 150000,
  })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0, { message: "Summa manfiy bo'lmasligi kerak" })
  countedCash!: number;

  @ApiPropertyOptional({ description: 'Izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /**
   * ESKIRGAN — e'tiborga olinmaydi. Yopish endi pul topshirmaydi (alohida
   * «Pul topshirish»). Maydon faqat eski mobil ilovalar yuborgani uchun
   * qoldirilgan: o'chirilsa server ularning so'rovini «maydon ortiqcha» deb
   * rad etardi va kassir kunni yopa olmasdi.
   */
  @ApiPropertyOptional({ deprecated: true, description: 'Eskirgan — e’tiborga olinmaydi' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0, { message: "Summa manfiy bo'lmasligi kerak" })
  handoverAmount?: number;

  @ApiPropertyOptional({ deprecated: true, description: 'Eskirgan — e’tiborga olinmaydi' })
  @IsOptional()
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  handoverToPlaceId?: string;

  @ApiPropertyOptional({
    description:
      'true bo‘lsa — kunni yopadi (snapshot + closed_at). Yopilgan kunda qayta yopib bo‘lmaydi.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  close?: boolean;
}
