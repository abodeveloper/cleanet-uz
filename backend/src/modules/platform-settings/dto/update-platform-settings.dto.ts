import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdatePlatformSettingsDto {
  // ===== Obuna qoidalari =====

  @ApiPropertyOptional({ description: 'Yangi korxonaga beriladigan sinov muddati (kun)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  subscriptionTrialDays?: number;

  @ApiPropertyOptional({ description: 'Tugashiga necha kun qolganda ogohlantirish' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  subscriptionWarnDays?: number;

  @ApiPropertyOptional({ description: 'Muddat tugagach imtiyozli muhlat (kun)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(90)
  subscriptionGraceDays?: number;

  @ApiPropertyOptional({
    description: "Muddati tugagan korxona necha kundan keyin avtomatik arxivlanadi (0 = o'chirilgan)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  autoArchiveDays?: number;

  @ApiPropertyOptional({
    description: "Arxivda shuncha kundan keyin «tozalashga tayyor» bo'ladi",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  purgeAfterDays?: number;

  @ApiPropertyOptional({
    description:
      "Platforma jurnali necha kun saqlanadi (0 = cheksiz). Mijozning audit sozlamasidan alohida",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  platformAuditRetentionDays?: number;

  @ApiPropertyOptional({
    description: 'AI savollar jurnali necha kun saqlanadi (0 = cheksiz)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  aiAssistantLogRetentionDays?: number;

  @ApiPropertyOptional({ description: 'BotFather token; bo‘sh = o‘chirish' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramBotToken?: string;

  @ApiPropertyOptional({ example: 'SmartWashBot' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  telegramBotUsername?: string;

  @ApiPropertyOptional({ description: 'Webhook secret; bo‘sh = o‘chirish' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramWebhookSecret?: string;

  @ApiPropertyOptional({
    description: 'Gemini API key; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  geminiApiKey?: string;

  @ApiPropertyOptional({
    example: 'gemini-2.5-flash',
    description: 'Gemini model nomi (bo‘sh = default)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  geminiModel?: string;

  @ApiPropertyOptional({ example: '+998 71 200 12 34' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  supportPhone?: string;

  @ApiPropertyOptional({ example: '+998 90 123 45 67' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  salesPhone?: string;

  @ApiPropertyOptional({ example: 'smartwash_uz' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contactTelegram?: string;

  @ApiPropertyOptional({ example: 'support@smartwash.uz' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactEmail?: string;

  @ApiPropertyOptional({ example: '@smartwash_uz' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactInstagram?: string;

  @ApiPropertyOptional({ example: 'https://facebook.com/smartwash' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactFacebook?: string;

  @ApiPropertyOptional({ example: 'https://smartwash.uz' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactWebsite?: string;

  @ApiPropertyOptional({ example: '1.0.0' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platformVersion?: string;
}
