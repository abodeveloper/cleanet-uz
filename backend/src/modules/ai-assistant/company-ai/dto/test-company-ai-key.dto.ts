import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { LLM_PROVIDERS, type LlmProvider } from '../../llm/llm.types';

/**
 * Saqlashdan OLDIN sinash: formadagi (hali saqlanmagan) kalit va model.
 * Bo'sh maydon — saqlangan qiymat.
 */
export class TestCompanyAiKeyDto {
  @ApiPropertyOptional({ enum: LLM_PROVIDERS })
  @IsOptional()
  @IsIn(LLM_PROVIDERS)
  llmProvider?: LlmProvider;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  model?: string;
}
