import { Injectable } from '@nestjs/common';
import { AzureSpeechClient } from './azure-speech.client';
import { GeminiClient } from './gemini.client';
import { azureLocaleFromUi, type AiEngine } from './llm/ai-tasks';
import type { LlmUsage } from './llm/llm.types';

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

  async transcribe(
    engine: AiEngine,
    input: {
      audio: Buffer;
      mimeType: string;
      filename?: string;
      locale?: string;
      /** Gemini ko'rsatmasi: til va yozuv. Azure faqat `locale` ni biladi. */
      hint: string;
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
          });
    return {
      text: result.text,
      model: result.model,
      usage: result.usage ?? null,
    };
  }
}
