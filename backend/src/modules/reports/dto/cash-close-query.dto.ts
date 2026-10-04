import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches } from 'class-validator';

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
