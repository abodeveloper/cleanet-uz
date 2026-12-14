import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { LLM_PROVIDERS, type LlmProvider } from '../../llm/llm.types';
import { AI_KEY_SOURCES, type AiKeySource } from '../company-ai-rules';

export class UpdateCompanyAiSettingsDto {
  /** AI orqali pul amallari (owner 2026-12-07) — standart o'chiq. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  moneyActions?: boolean;

  @ApiPropertyOptional({ enum: AI_KEY_SOURCES })
  @IsOptional()
  @IsIn(AI_KEY_SOURCES)
  keySource?: AiKeySource;

  @ApiPropertyOptional({ enum: LLM_PROVIDERS })
  @IsOptional()
  @IsIn(LLM_PROVIDERS)
  llmProvider?: LlmProvider;

  /** Bo‘sh = o‘zgartirmaslik. O‘chirish — `clearGeminiApiKey`. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  geminiApiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  geminiModel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  anthropicApiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  anthropicModel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  deepinfraApiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  deepinfraModel?: string;

  @ApiPropertyOptional({ description: 'Saqlangan Gemini kalitini o‘chirish' })
  @IsOptional()
  @IsBoolean()
  clearGeminiApiKey?: boolean;

  @ApiPropertyOptional({ description: 'Saqlangan Claude kalitini o‘chirish' })
  @IsOptional()
  @IsBoolean()
  clearAnthropicApiKey?: boolean;

  @ApiPropertyOptional({ description: 'Saqlangan DeepInfra kalitini o‘chirish' })
  @IsOptional()
  @IsBoolean()
  clearDeepinfraApiKey?: boolean;

  @ApiPropertyOptional({ description: 'Azure Speech API kaliti' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  azureSpeechApiKey?: string;

  @ApiPropertyOptional({ description: 'Azure Speech region' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  azureSpeechRegion?: string | null;

  @ApiPropertyOptional({ description: 'Saqlangan Azure Speech kalitini o‘chirish' })
  @IsOptional()
  @IsBoolean()
  clearAzureSpeechApiKey?: boolean;
}
