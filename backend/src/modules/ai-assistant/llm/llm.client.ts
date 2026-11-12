import { Injectable } from '@nestjs/common';
import { GeminiClient } from '../gemini.client';
import { AnthropicClient } from './anthropic.client';
import { DeepInfraClient } from './deepinfra.client';
import { recordLlmUsage } from './llm-meter';
import type {
  LlmGenerateInput,
  LlmJsonResult,
  LlmTextResult,
} from './llm.types';

/**
 * Yagona kirish nuqtasi: yordamchi kodi qaysi provayder ishlayotganini
 * bilmaydi. Provayder `LlmConfig` da keladi (super admin sozlamasi —
 * `PlatformSettingsService.getLlmConfig`), shuning uchun bitta so'rov
 * davomida reja, amal va javob bir xil provayderda ishlaydi.
 *
 * Embedding va ovoz — faqat Gemini (`GeminiClient` to'g'ridan-to'g'ri):
 * Claude / DeepInfra'da bunday API yo'q.
 */
@Injectable()
export class LlmClient {
  constructor(
    private readonly gemini: GeminiClient,
    private readonly anthropic: AnthropicClient,
    private readonly deepinfra: DeepInfraClient,
  ) {}

  async generateText(input: LlmGenerateInput): Promise<LlmTextResult> {
    const result: LlmTextResult =
      input.llm.provider === 'anthropic'
        ? await this.anthropic.generateText(input)
        : input.llm.provider === 'deepinfra'
          ? await this.deepinfra.generateText(input)
          : {
              ...(await this.gemini.generateText({
                ...input,
                apiKey: input.llm.apiKey,
                model: input.llm.model,
              })),
              provider: 'gemini',
            };
    recordLlmUsage(result.usage);
    return result;
  }

  async generateJson(input: LlmGenerateInput): Promise<LlmJsonResult> {
    const result: LlmJsonResult =
      input.llm.provider === 'anthropic'
        ? await this.anthropic.generateJson(input)
        : input.llm.provider === 'deepinfra'
          ? await this.deepinfra.generateJson(input)
          : {
              ...(await this.gemini.generateJson({
                ...input,
                apiKey: input.llm.apiKey,
                model: input.llm.model,
              })),
              provider: 'gemini',
            };
    recordLlmUsage(result.usage);
    return result;
  }
}
