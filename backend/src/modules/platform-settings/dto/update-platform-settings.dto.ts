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
}
