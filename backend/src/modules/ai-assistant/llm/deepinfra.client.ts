import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { toJsonSchema } from './json-schema';
import { emptyBalanceError, LlmProviderError } from './llm-errors';
import { sseData } from './sse-data';
import type {
  LlmToolCall,
  LlmToolReply,
  LlmToolSession,
  LlmToolSpec,
  LlmToolStepOptions,
  LlmToolTurn,
} from './llm-tools.types';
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

type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      tool_calls?: Array<{
        id: string;
        type: 'function';
        function: { name: string; arguments: string };
      }>;
    }
  | { role: 'tool'; tool_call_id: string; content: string };

/** Oqimdagi tool chaqiruvi bo'lagi — `index` bo'yicha yig'iladi. */
type ToolCallDelta = {
  index?: number;
  id?: string;
  function?: { name?: string; arguments?: string };
};

type ChatChoice = {
  message?: { content?: string | null };
  /** Oqimdagi bo'lak (`stream: true`). */
  delta?: { content?: string | null; tool_calls?: ToolCallDelta[] };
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

  /**
   * OpenAI uslubidagi function calling: `tools` + `tool_choice`. Model nomi
   * erkin (DeepSeek, Qwen…) — tool'ni qo'llamaydigan model 4xx beradi va
   * yordamchi eski reja yo'liga o'tadi.
   */
  openToolSession(
    input: LlmGenerateInput,
    tools: LlmToolSpec[],
  ): LlmToolSession {
    const messages: ChatMessage[] = this.messages(
      input.systemInstruction,
      input.history ?? [],
      input.userText,
    );
    const toolDefs = tools.map((t) => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));

    return {
      step: async (
        replies: LlmToolReply[] | null,
        opts: LlmToolStepOptions,
      ): Promise<LlmToolTurn> => {
        for (const r of replies ?? []) {
          messages.push({
            role: 'tool',
            tool_call_id: r.id,
            content: r.content,
          });
        }
        const res = await this.post(
          input,
          {
            maxTokens: input.maxOutputTokens ?? 8_000,
            timeout: TIMEOUT_TEXT_MS,
          },
          true,
          {
            messages,
            tools: toolDefs,
            tool_choice: !opts.tools
              ? 'none'
              : opts.requireTool && supportsForcedToolChoice(input.llm.model)
                ? 'required'
                : 'auto',
          },
        );

        let text = '';
        let model = input.llm.model;
        let usage: LlmUsage | null = null;
        const partial = new Map<
          number,
          { id: string; name: string; args: string }
        >();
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
            const delta = chunk.choices?.[0]?.delta;
            if (delta?.content) {
              text += delta.content;
              opts.onText?.(delta.content);
            }
            for (const tc of delta?.tool_calls ?? []) {
              const key = tc.index ?? partial.size;
              const cur = partial.get(key) ?? { id: '', name: '', args: '' };
              if (tc.id) cur.id = tc.id;
              if (tc.function?.name) cur.name += tc.function.name;
              if (tc.function?.arguments) cur.args += tc.function.arguments;
              partial.set(key, cur);
            }
          }
        } catch (err) {
          if (err instanceof ServiceUnavailableException) throw err;
          this.logger.warn(`DeepInfra oqim uzildi: ${String(err)}`);
          throw new ServiceUnavailableException(
            'DeepInfra javobi yarim yo‘lda uzildi (tarmoq yoki timeout).',
          );
        }

        const calls: LlmToolCall[] = [...partial.entries()]
          .sort(([a], [b]) => a - b)
          .map(([i, c]) => ({
            id: c.id || `call_${messages.length}_${i}`,
            name: c.name,
            args: this.parseArgs(c.args),
          }));
        messages.push({
          role: 'assistant',
          content: text || null,
          ...(calls.length
            ? {
                tool_calls: calls.map((c) => ({
                  id: c.id,
                  type: 'function' as const,
                  function: { name: c.name, arguments: JSON.stringify(c.args) },
                })),
              }
            : {}),
        });
        if (!calls.length && !text.trim()) {
          throw new ServiceUnavailableException(
            'DeepInfra bo‘sh javob qaytardi.',
          );
        }
        return { text: text.trim(), calls, model, usage };
      },
    };
  }

  /** Model yozgan argumentlar — ishonchsiz; buzilgan bo'lsa bo'sh. */
  private parseArgs(raw: string): Record<string, unknown> {
    try {
      const v: unknown = JSON.parse(raw || '{}');
      return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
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
      parsed = parseJsonLoose(text);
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
    /** Tool sessiyasi: tayyor xabarlar va `tools` (aks holda savol + tarix). */
    extra?: Record<string, unknown>,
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
      ...extra,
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

    let res: Response | null = null;
    const startedAt = Date.now();
    // Ulanish uzilsa (so'rov serverga yetmagan) — BIR marta darhol qayta.
    // Vaqt tugaganda qayta urinilmaydi (javob baribir kech). Sinovda
    // birinchi so'rov ~10 s da «fetch failed» bo'lib, mijozga «javob bera
    // olmadim» va operatorga bekor xabar ketardi.
    for (let attempt = 0; attempt < 2 && !res; attempt++) {
      const left = opts.timeout - (Date.now() - startedAt);
      try {
        res = await fetch(API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${input.llm.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(Math.max(left, 1_000)),
        });
      } catch (err) {
        this.logger.warn(`DeepInfra tarmoq xato: ${String(err)}`);
        const name = (err as { name?: string } | null)?.name;
        const timedOut = name === 'TimeoutError' || name === 'AbortError';
        if (timedOut || attempt === 1 || left < 5_000) {
          throw new ServiceUnavailableException(
            'DeepInfra javob bermadi (tarmoq yoki timeout).',
          );
        }
      }
    }
    if (!res) {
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
    // 402 — hisobda pul tugagan. Ilgari «boshqa xato» sanalardi: super adminga
    // xabar bormas, xodim inglizcha matn ko'rardi (jonli holat, 2026-12-25).
    if (res.status === 402) throw emptyBalanceError();
    if (res.status === 429) {
      throw new LlmProviderError(
        'DeepInfra limiti tugagan yoki band. Birozdan keyin qayta urinib ko‘ring.',
        'quota',
      );
    }
    // Noto'g'ri model nomi — 404 (DeepInfra «Model is not available»):
    // sozlamada tuzatiladi, shuning uchun `model` — o'z kalitida rahbarga,
    // Cleanet kalitida super adminga aniq sabab boradi.
    if (res.status === 404) {
      throw new LlmProviderError(
        'DeepInfra modelni topmadi — model nomini tekshiring.',
        'model',
      );
    }
    throw new ServiceUnavailableException(
      `AI hozir javob bermadi (${res.status}). Birozdan keyin qayta urinib ko‘ring.`,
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

/**
 * DeepInfra'dagi Anthropic modellari (`anthropic/claude-…`) tool'ni MAJBURAN
 * chaqirishni (`tool_choice: required`) rad etadi — 400 qaytaradi va har
 * ma'lumot savolida tool rejimi yiqilib, zaxira reja yo'liga tushilardi.
 * Ularga `auto`; ma'lumot olinishi `seedCalls` va promptdagi qoida bilan.
 */
export function supportsForcedToolChoice(model: string): boolean {
  return !/^anthropic\//i.test(model.trim());
}

/**
 * JSON javobi: ba'zi modellar (DeepInfra'dagi Claude) `json_schema` ni
 * qo'llamaydi va JSON'ni ```json … ``` ichida yoki izoh bilan yozadi.
 * Avval to'g'ridan-to'g'ri, keyin qobiqsiz, keyin birinchi `{`…oxirgi `}`.
 */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(t)?.[1];
    if (fenced) {
      try {
        return JSON.parse(fenced.trim());
      } catch {
        /* keyingisi */
      }
    }
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('JSON topilmadi');
  }
}
