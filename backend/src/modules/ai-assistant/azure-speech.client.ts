import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  DEFAULT_AZURE_SPEECH_MODEL,
  DEFAULT_AZURE_TTS_VOICE,
  isAzureTtsVoice,
  type AzureTtsVoice,
} from './llm/ai-tasks';
import { LlmProviderError } from './llm/llm-errors';
import type { LlmUsage } from './llm/llm.types';

/** Azure Fast Transcription (GA) — webm/mp3/wav qabul qiladi. */
const STT_API_VERSION = '2024-11-15';

export type AzureTranscribeResult = {
  text: string;
  model: string;
  usage: LlmUsage;
  durationMs: number;
};

export type AzureSpeakResult = {
  audio: Buffer;
  contentType: string;
  model: string;
  usage: LlmUsage;
};

/**
 * Azure Speech REST — SDK yo'q (dependency tasdiqsiz). STT: Fast
 * Transcription; TTS: neural SSML. Auth: `Ocp-Apim-Subscription-Key`.
 */
@Injectable()
export class AzureSpeechClient {
  private readonly logger = new Logger(AzureSpeechClient.name);

  async transcribe(input: {
    apiKey: string;
    region: string;
    audio: Buffer;
    mimeType: string;
    filename: string;
    locale: string;
  }): Promise<AzureTranscribeResult> {
    const region = input.region.trim();
    const url =
      `https://${region}.api.cognitive.microsoft.com/speechtotext` +
      `/transcriptions:transcribe?api-version=${STT_API_VERSION}`;

    const form = new FormData();
    const blob = new Blob([new Uint8Array(input.audio)], {
      type: input.mimeType,
    });
    form.append('audio', blob, input.filename || 'voice.webm');
    form.append(
      'definition',
      JSON.stringify({
        locales: [input.locale],
        profanityFilterMode: 'None',
      }),
    );

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': input.apiKey,
          Accept: 'application/json',
        },
        body: form,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      this.logger.warn(`Azure STT tarmoq: ${String(err)}`);
      throw new LlmProviderError(
        'Azure Speech javob bermadi (tarmoq yoki timeout).',
        'other',
      );
    }

    if (!res.ok) {
      const msg = await this.readError(res);
      this.throwHttp(res.status, msg, 'STT');
    }

    const body = (await res.json()) as {
      durationMilliseconds?: number;
      combinedPhrases?: Array<{ text?: string }>;
      phrases?: Array<{ text?: string }>;
    };
    const text = (
      body.combinedPhrases?.map((p) => p.text ?? '').join(' ') ||
      body.phrases?.map((p) => p.text ?? '').join(' ') ||
      ''
    ).trim();
    const durationMs = Math.max(0, Number(body.durationMilliseconds) || 0);
    // Hisob: 1 ms audio ≈ 1 «token» (admin Azure soatlik narxni 1 mln ms ga
    // aylantirib kiritadi). Chiqish — matn belgilari.
    return {
      text,
      model: DEFAULT_AZURE_SPEECH_MODEL,
      durationMs,
      usage: {
        inputTokens: durationMs || Math.max(1, Math.ceil(input.audio.length / 32)),
        outputTokens: text.length,
      },
    };
  }

  async speak(input: {
    apiKey: string;
    region: string;
    text: string;
    locale: string;
    voice?: string | null;
  }): Promise<AzureSpeakResult> {
    const region = input.region.trim();
    const voice = this.resolveVoice(input.voice, input.locale);
    const url = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;
    const ssml =
      `<speak version='1.0' xml:lang='${escapeXml(input.locale)}'>` +
      `<voice xml:lang='${escapeXml(input.locale)}' name='${escapeXml(voice)}'>` +
      `${escapeXml(input.text)}` +
      `</voice></speak>`;

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': input.apiKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'CleanetAssistant',
        },
        body: ssml,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      this.logger.warn(`Azure TTS tarmoq: ${String(err)}`);
      throw new LlmProviderError(
        'Azure Speech javob bermadi (tarmoq yoki timeout).',
        'other',
      );
    }

    if (!res.ok) {
      const msg = await this.readError(res);
      this.throwHttp(res.status, msg, 'TTS');
    }

    const audio = Buffer.from(await res.arrayBuffer());
    if (!audio.length) {
      throw new ServiceUnavailableException('Azure TTS bo‘sh audio qaytardi.');
    }
    // Hisob: 1 belgi ≈ 1 token (admin 1 mln belgi narxini kiritadi).
    return {
      audio,
      contentType: 'audio/mpeg',
      model: voice,
      usage: {
        inputTokens: input.text.length,
        outputTokens: 0,
      },
    };
  }

  private resolveVoice(
    raw: string | null | undefined,
    locale: string,
  ): AzureTtsVoice | string {
    if (isAzureTtsVoice(raw)) return raw;
    if (raw?.trim()) return raw.trim();
    // Faqat o‘zbekcha Madina/Sardor; boshqa tillarda Azure default ovoz.
    if (locale.toLowerCase().startsWith('uz')) return DEFAULT_AZURE_TTS_VOICE;
    if (locale.startsWith('ru')) return 'ru-RU-SvetlanaNeural';
    if (locale.startsWith('en')) return 'en-US-JennyNeural';
    return DEFAULT_AZURE_TTS_VOICE;
  }

  private throwHttp(status: number, msg: string, kind: 'STT' | 'TTS'): never {
    this.logger.warn(`Azure ${kind} ${status}: ${msg}`);
    if (status === 401 || status === 403) {
      throw new LlmProviderError(
        'Azure Speech kaliti noto‘g‘ri yoki ruxsat yo‘q.',
        'auth',
      );
    }
    if (status === 429) {
      throw new LlmProviderError(
        'Azure Speech limiti tugagan yoki band. Birozdan keyin qayta urinib ko‘ring.',
        'quota',
      );
    }
    throw new LlmProviderError(
      `Azure Speech xato (${status}): ${msg}`,
      'other',
    );
  }

  private async readError(res: Response): Promise<string> {
    try {
      const text = await res.text();
      return text.slice(0, 240) || res.statusText;
    } catch {
      return res.statusText;
    }
  }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
