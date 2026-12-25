import { Injectable, Logger } from '@nestjs/common';
import type { AssistantPerson } from '../dialog-memory';
import { LlmProviderError } from '../llm/llm-errors';
import {
  TALK_MODEL,
  TALK_TOKEN_SECONDS,
  TALK_TOOL,
  talkInstruction,
  talkLanguage,
  talkQuota,
} from './talk-rules';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TIMEOUT_MS = 15_000;

/** Google chegarasi: qachon ochilishi ma'lum — odamga vaqti aytiladi. */
export class TalkQuotaError extends LlmProviderError {
  constructor(readonly limit: { until: number; daily: boolean }) {
    super(
      'Ovozli suhbat hozir band. Birozdan keyin qayta urinib ko‘ring.',
      'quota',
    );
  }
}

/**
 * Google Live Interactions — faqat server qismi: suhbatni ochish va brauzerga
 * bir martalik kalit berish. Ovoz brauzer bilan Google o'rtasida to'g'ridan
 * boradi (WebRTC) — server orqali o'tsa kechikish qo'shilardi. SDK yo'q:
 * uchta REST so'rov uchun yangi paket shart emas.
 */
@Injectable()
export class GeminiLiveClient {
  private readonly logger = new Logger(GeminiLiveClient.name);

  async open(input: {
    apiKey: string;
    voice: string;
    locale: string | undefined;
    seed: string | null;
    person: AssistantPerson;
  }): Promise<string> {
    const res = await this.call('', input.apiKey, 'POST', {
      model: TALK_MODEL,
      // Bu modelda majburiy; suhbat Google'da saqlanmaydi.
      store: false,
      system_instruction: talkInstruction(input.locale, input.person),
      tools: [TALK_TOOL],
      generation_config: {
        // `low` da javob ~11 soniyada kelardi, `minimal` da 3–4 (2026-12-24).
        thinking_level: 'minimal',
        speech_config: [
          { voice: input.voice, language: talkLanguage(input.locale).code },
        ],
      },
      ...(input.seed ? { input: input.seed, input_mode: 'silent' } : {}),
    });
    const id = (res as { id?: unknown }).id;
    if (typeof id !== 'string' || !id) {
      throw new LlmProviderError('Ovozli suhbat ochilmadi.', 'other');
    }
    return id;
  }

  async token(apiKey: string, interactionId: string): Promise<string> {
    const res = await this.call(
      `/${encodeURIComponent(interactionId)}/auth_tokens`,
      apiKey,
      'POST',
      {
        expire_time: new Date(
          Date.now() + TALK_TOKEN_SECONDS * 1000,
        ).toISOString(),
      },
    );
    const token = (res as { auth_token?: unknown }).auth_token;
    if (typeof token !== 'string' || !token) {
      throw new LlmProviderError('Ovozli suhbat ochilmadi.', 'other');
    }
    return token;
  }

  /** Qayta ulanib bo'lmasin. Xatosi jim: suhbat baribir yopilgan. */
  async remove(apiKey: string, interactionId: string): Promise<void> {
    await this.call(
      `/${encodeURIComponent(interactionId)}`,
      apiKey,
      'DELETE',
    ).catch(() => undefined);
  }

  private async call(
    path: string,
    apiKey: string,
    method: 'POST' | 'DELETE',
    body?: unknown,
  ): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.warn(`Gemini Live tarmoq: ${String(err)}`);
      throw new LlmProviderError(
        'Ovozli suhbat xizmati javob bermadi. Qayta urinib ko‘ring.',
        'other',
      );
    }
    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    if (res.ok) return json;
    this.logger.warn(
      `Gemini Live ${res.status}: ${(json.error?.message ?? '').slice(0, 200)}`,
    );
    if (res.status === 401 || res.status === 403) {
      throw new LlmProviderError(
        'Gemini API kaliti noto‘g‘ri yoki ovozli suhbatga ruxsati yo‘q.',
        'auth',
      );
    }
    if (res.status === 429) {
      throw new TalkQuotaError(talkQuota(json.error?.message ?? ''));
    }
    throw new LlmProviderError(
      'Ovozli suhbat ochilmadi. Qayta urinib ko‘ring.',
      res.status === 404 && method === 'POST' && !path ? 'model' : 'other',
    );
  }
}
