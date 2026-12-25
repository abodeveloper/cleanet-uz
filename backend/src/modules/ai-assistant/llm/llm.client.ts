import { Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AI_PLATFORM_KEY_FAILED_EVENT,
  type AiPlatformKeyFailedEvent,
} from '../../../common/events/ai-key.event';
import { GeminiClient } from '../gemini.client';
import { AnthropicClient } from './anthropic.client';
import { DeepInfraClient } from './deepinfra.client';
import { isEmptyBalance, llmFailureReason } from './llm-errors';
import { recordLlmUsage } from './llm-meter';
import type { LlmToolSession, LlmToolSpec } from './llm-tools.types';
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
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /**
   * Cleanet kaliti rad etilsa (kalit, kvota, model) — super adminga signal.
   * Aks holda hamma korxonada AI jim to'xtaydi: xodim «AI javob bermadi»
   * ko'radi, kalitni tuzata oladigan odam esa bilmaydi (2026-12-07 tahlil).
   * `other` (tarmoq, 5xx) — o'tkinchi, signal yo'q. O'z kaliti — rahbarga,
   * `AiUsageService.ownKeyError` da. Xato o'zgarmay qaytadi.
   */
  private watch<T>(input: LlmGenerateInput, run: () => Promise<T>): Promise<T> {
    return run().catch((err: unknown) => {
      const reason = llmFailureReason(err);
      if (input.llm.keySource === 'platform' && reason && reason !== 'other') {
        const event: AiPlatformKeyFailedEvent = {
          provider: input.llm.provider,
          model: input.llm.model,
          reason,
          ...(isEmptyBalance(err) ? { balance: true as const } : {}),
        };
        this.events?.emit(AI_PLATFORM_KEY_FAILED_EVENT, event);
      }
      throw err;
    });
  }

  generateText(input: LlmGenerateInput): Promise<LlmTextResult> {
    return this.watch(input, () => this.text(input));
  }

  private async text(input: LlmGenerateInput): Promise<LlmTextResult> {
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

  /**
   * Tool chaqiruvli suhbat — provayderning o'z function calling'i bilan.
   * Har qadamning sarfi hisoblagichga yoziladi (`withLlmMeter`), ya'ni
   * ko'p qadamli javob ham to'liq hisobga tushadi.
   */
  openToolSession(
    input: LlmGenerateInput,
    tools: LlmToolSpec[],
  ): LlmToolSession {
    const session: LlmToolSession =
      input.llm.provider === 'anthropic'
        ? this.anthropic.openToolSession(input, tools)
        : input.llm.provider === 'deepinfra'
          ? this.deepinfra.openToolSession(input, tools)
          : this.gemini.openToolSession(
              { ...input, apiKey: input.llm.apiKey, model: input.llm.model },
              tools,
            );
    return {
      step: async (replies, opts) => {
        const turn = await this.watch(input, () => session.step(replies, opts));
        recordLlmUsage(turn.usage);
        return turn;
      },
    };
  }

  generateJson(input: LlmGenerateInput): Promise<LlmJsonResult> {
    return this.watch(input, () => this.json(input));
  }

  private async json(input: LlmGenerateInput): Promise<LlmJsonResult> {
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
