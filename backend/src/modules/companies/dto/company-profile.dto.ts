import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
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

  @ApiPropertyOptional({
    description: 'Mijozlar uchun aloqa telefoni (botda ko‘rinadi)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiPropertyOptional({ description: 'Korxona manzili' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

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

  /** Audit jurnallarini saqlash muddati (kun). Min 30, max 3650. */
  @ApiPropertyOptional({ minimum: 30, maximum: 3650, default: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  auditRetentionDays?: number;

  @ApiPropertyOptional({ description: 'Korxona mijoz boti username (@siz)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  telegramBotUsername?: string;

  @ApiPropertyOptional({
    description: 'Telegram bot description / bio (max 512)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  telegramBotDescription?: string;

  @ApiPropertyOptional({ description: 'BotFather token (bo‘sh = o‘chirish)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramBotToken?: string;

  @ApiPropertyOptional({ description: 'Webhook secret (bo‘sh = o‘chirish)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramWebhookSecret?: string;
}
