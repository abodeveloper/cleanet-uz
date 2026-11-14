import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { toJsonSchema } from './json-schema';
import { LlmProviderError } from './llm-errors';
import { sseData } from './sse-data';
import type {
  LlmGenerateInput,
  LlmJsonResult,
  LlmTextResult,
  LlmTurn,
  LlmUsage,
} from './llm.types';

const API_URL = 'https://api.deepinfra.com/v1/openai/chat/completions';
const TIMEOUT_TEXT_MS = 60_000;
const TIMEOUT_JSON_MS = 25_000;

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

type ChatChoice = {
  message?: { content?: string | null };
  /** Oqimdagi bo'lak (`stream: true`). */
  delta?: { content?: string | null };
};

type ChatResponse = {
  id?: string;
  model?: string;
  choices?: ChatChoice[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    /** OpenAI shakli: `prompt_tokens` ichidan keshdan o'qilgani. */
    prompt_tokens_details?: { cached_tokens?: number } | null;
  };
  error?: { message?: string };
};

/**
 * DeepInfra — OpenAI-compatible chat. Model nomi sozlamadan keladi
 * (DeepSeek, Qwen, Llama…); kodga qotirilmaydi.
 */
@Injectable()
export class DeepInfraClient {
  private readonly logger = new Logger(DeepInfraClient.name);

  async generateText(input: LlmGenerateInput): Promise<LlmTextResult> {
    if (input.stream) return this.generateTextStream(input, input.stream);
    const data = await this.chat(input, {
      maxTokens: input.maxOutputTokens ?? 8_000,
      timeout: TIMEOUT_TEXT_MS,
    });
    const text = data.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) {
      throw new ServiceUnavailableException('DeepInfra bo‘sh javob qaytardi.');
    }
    const model = data.model || input.llm.model;
    return {
      text,
      provider: 'deepinfra',
      model,
      tried: [model],
      usage: this.usageOf(data),
    };
  }

  /**
   * OpenAI uslubidagi oqim: `choices[0].delta.content` bo'laklari, oxirida
   * `usage` (`stream_options.include_usage`) va `[DONE]`.
   */
  private async generateTextStream(
    input: LlmGenerateInput,
    stream: NonNullable<LlmGenerateInput['stream']>,
  ): Promise<LlmTextResult> {
    const res = await this.post(
      input,
      { maxTokens: input.maxOutputTokens ?? 8_000, timeout: TIMEOUT_TEXT_MS },
      true,
    );
    let text = '';
    let model = input.llm.model;
    let usage: LlmUsage | null = null;
    try {
      for await (const data of sseData(res.body!)) {
        if (data === '[DONE]') break;
        let chunk: ChatResponse;
        try {
          chunk = JSON.parse(data) as ChatResponse;
        } catch {
          continue;
        }
        if (chunk.error?.message) {
          throw new ServiceUnavailableException(
            `DeepInfra xato: ${chunk.error.message}`,
          );
        }
        if (chunk.model) model = chunk.model;
        if (chunk.usage) usage = this.usageOf(chunk);
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) {
          text += delta;
          stream.onText(delta);
        }
      }
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      this.logger.warn(`DeepInfra oqim uzildi: ${String(err)}`);
      throw new ServiceUnavailableException(
        'DeepInfra javobi yarim yo‘lda uzildi (tarmoq yoki timeout).',
      );
    }
    text = text.trim();
    if (!text) {
      throw new ServiceUnavailableException('DeepInfra bo‘sh javob qaytardi.');
    }
    return { text, provider: 'deepinfra', model, tried: [model], usage };
  }

  async generateJson(input: LlmGenerateInput): Promise<LlmJsonResult> {
    const schema = input.responseSchema
      ? toJsonSchema(input.responseSchema)
      : undefined;
    const data = await this.chat(input, {
      maxTokens: 4_000,
      timeout: Math.max(input.timeoutMs ?? 0, TIMEOUT_JSON_MS),
      schema,
    });
    const text = data.choices?.[0]?.message?.content?.trim() ?? '';
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ServiceUnavailableException('DeepInfra JSON javobi buzilgan.');
    }
    const model = data.model || input.llm.model;
    return {
      data: parsed,
      provider: 'deepinfra',
      model,
      tried: [model],
      usage: this.usageOf(data),
    };
  }

  private async chat(
    input: LlmGenerateInput,
    opts: {
      maxTokens: number;
      timeout: number;
      schema?: Record<string, unknown>;
    },
  ): Promise<ChatResponse> {
    const res = await this.post(input, opts, false);
    const raw = (await res.json().catch(() => null)) as ChatResponse | null;
    if (!raw) {
      throw new ServiceUnavailableException('DeepInfra javobi o‘qilmadi.');
    }
    return raw;
  }

  /** So'rov yuboradi; xato javobni provayder xatosiga aylantiradi. */
  private async post(
    input: LlmGenerateInput,
    opts: {
      maxTokens: number;
      timeout: number;
      schema?: Record<string, unknown>;
    },
    streaming: boolean,
  ): Promise<Response> {
    const model = input.llm.model?.trim();
    if (!model) {
      throw new LlmProviderError(
        'DeepInfra model nomi kiritilmagan. Sozlamalarda modelni yozing.',
        'model',
      );
    }

    const body: Record<string, unknown> = {
      model,
      messages: this.messages(
        input.systemInstruction,
        input.history ?? [],
        input.userText,
      ),
      max_tokens: opts.maxTokens,
      temperature: opts.schema ? 0.2 : 0.4,
      ...(streaming
        ? { stream: true, stream_options: { include_usage: true } }
        : {}),
    };
    if (opts.schema) {
      // DeepInfra structured outputs — json_schema (OpenAI uslubi).
      body.response_format = {
        type: 'json_schema',
        json_schema: {
          name: 'cleanet_response',
          schema: opts.schema,
          strict: true,
        },
      };
    }

    let res: Response;
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${input.llm.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeout),
      });
    } catch (err) {
      this.logger.warn(`DeepInfra tarmoq xato: ${String(err)}`);
      throw new ServiceUnavailableException(
        'DeepInfra javob bermadi (tarmoq yoki timeout).',
      );
    }

    if (res.ok && (!streaming || res.body)) return res;
    const raw = (await res.json().catch(() => null)) as ChatResponse | null;
    const msg =
      raw?.error?.message ||
      (typeof raw === 'object' && raw
        ? JSON.stringify(raw).slice(0, 200)
        : `HTTP ${res.status}`);
    this.logger.warn(`DeepInfra ${res.status}: ${msg}`);
    if (res.status === 401 || res.status === 403) {
      throw new LlmProviderError(
        'DeepInfra API kaliti noto‘g‘ri yoki ruxsat yo‘q.',
        'auth',
      );
    }
    if (res.status === 429) {
      throw new LlmProviderError(
        'DeepInfra limiti tugagan yoki band. Birozdan keyin qayta urinib ko‘ring.',
        'quota',
      );
    }
    throw new ServiceUnavailableException(
      `DeepInfra xato (${res.status}): ${msg}`,
    );
  }

  private messages(
    system: string,
    history: LlmTurn[],
    userText: string,
  ): ChatMessage[] {
    const out: ChatMessage[] = [{ role: 'system', content: system }];
    for (const turn of history) {
      out.push({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content: turn.text,
      });
    }
    out.push({ role: 'user', content: userText });
    return out;
  }

  private usageOf(data: ChatResponse): LlmUsage | null {
    const u = data.usage;
    if (!u) return null;
    return {
      inputTokens: Number(u.prompt_tokens ?? 0),
      outputTokens: Number(u.completion_tokens ?? 0),
      cachedInputTokens: Number(u.prompt_tokens_details?.cached_tokens ?? 0),
    };
  }
}
