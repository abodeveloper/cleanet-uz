import { Injectable } from '@nestjs/common';
import { AzureSpeechClient } from './azure-speech.client';
import { GeminiClient } from './gemini.client';
import { azureLocaleFromUi, type AiEngine } from './llm/ai-tasks';
import type { LlmConfig, LlmUsage } from './llm/llm.types';

/**
 * Ovoz → matn, provayderni o'zi tanlaydi (Azure yoki Gemini). Xodim diktovkasi
 * va mijoz ovozi bir yo'ldan o'tadi; chegara, sarf va xato matni — chaqiruvchida.
 */
@Injectable()
export class SpeechToTextService {
  constructor(
    private readonly gemini: GeminiClient,
    private readonly azure: AzureSpeechClient,
  ) {}

  /**
   * Rasm → qisqa tavsif. Faqat Gemini kaliti bilan (suhbatniki yoki
   * ovozniki); boshqa provayderda `null` — rasm operatorga boradi.
   */
  async describeImage(
    llm: Pick<LlmConfig, 'provider' | 'apiKey' | 'model' | 'speech'>,
    input: { image: Buffer; mimeType: string; prompt: string },
  ): Promise<{ text: string; model: string; usage: LlmUsage | null } | null> {
    const engine =
      llm.provider === 'gemini'
        ? { apiKey: llm.apiKey, model: llm.model }
        : llm.speech?.provider === 'gemini'
          ? llm.speech
          : null;
    if (!engine) return null;
    const r = await this.gemini.transcribeAudio({
      apiKey: engine.apiKey,
      model: engine.model,
      mimeType: input.mimeType,
      base64: input.image.toString('base64'),
      localeHint: '',
      prompt: input.prompt,
    });
    return { text: r.text, model: r.model, usage: r.usage ?? null };
  }

  async transcribe(
    engine: AiEngine,
    input: {
      audio: Buffer;
      mimeType: string;
      filename?: string;
      locale?: string;
      /** Gemini ko'rsatmasi: til va yozuv. Azure faqat `locale` ni biladi. */
      hint: string;
      /** Gemini: to'liq topshiriq (xodim diktovkasi — `dictationPrompt`). */
      prompt?: string;
    },
  ): Promise<{ text: string; model: string; usage: LlmUsage | null }> {
    const result =
      engine.provider === 'azure'
        ? await this.azure.transcribe({
            apiKey: engine.apiKey,
            region: engine.region || '',
            audio: input.audio,
            mimeType: input.mimeType,
            filename: input.filename || 'voice.webm',
            locale: azureLocaleFromUi(input.locale),
          })
        : await this.gemini.transcribeAudio({
            apiKey: engine.apiKey,
            model: engine.model,
            mimeType: input.mimeType,
            base64: input.audio.toString('base64'),
            localeHint: input.hint,
            prompt: input.prompt,
          });
    return {
      text: result.text,
      model: result.model,
      usage: result.usage ?? null,
    };
  }
}
