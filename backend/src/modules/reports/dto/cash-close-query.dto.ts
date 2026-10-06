import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches } from 'class-validator';

/** Yopishlar tarixi: davr (biznes kunlari) va ixtiyoriy kassa. */
export class CashCloseHistoryQueryDto {
  @ApiPropertyOptional({ description: 'Boshlanish kuni (YYYY-MM-DD). Berilmasa — oy boshi.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Sana YYYY-MM-DD formatida bo'lishi kerak" })
  from?: string;

  @ApiPropertyOptional({ description: 'Tugash kuni (YYYY-MM-DD). Berilmasa — bugun.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Sana YYYY-MM-DD formatida bo'lishi kerak" })
  to?: string;

  @ApiPropertyOptional({ description: 'Faqat shu kassa.' })
  @IsOptional()
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  placeId?: string;
}

export class CashCloseQueryDto {
  @ApiPropertyOptional({
    description: 'Biznes kuni (YYYY-MM-DD). Berilmasa — bugun.',
    example: '2026-07-18',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: "Sana YYYY-MM-DD formatida bo'lishi kerak",
  })
  date?: string;

  @ApiPropertyOptional({ description: 'Qaysi kassa. Berilmasa — so‘rovchining o‘z kassasi.' })
  @IsOptional()
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  placeId?: string;
}
