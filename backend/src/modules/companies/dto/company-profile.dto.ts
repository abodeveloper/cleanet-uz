import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateCompanyProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  // Kechish uchun maksimal summa (0 = kechish o'chirilgan)
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  waiverMaxAmount?: number;

  // Izohsiz kechish chegarasi (waiverCommentThreshold ≤ waiverMaxAmount)
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  waiverCommentThreshold?: number;

  // Yetkazishdan keyin avtomatik sifat baholash qo'ng'irog'i yoqilganmi
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  qualityCallEnabled?: boolean;
}
