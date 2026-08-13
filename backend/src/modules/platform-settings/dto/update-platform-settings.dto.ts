import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdatePlatformSettingsDto {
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
}
