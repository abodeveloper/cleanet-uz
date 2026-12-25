import Anthropic from '@anthropic-ai/sdk';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { toJsonSchema } from './json-schema';
import type {
  LlmToolReply,
  LlmToolSession,
  LlmToolSpec,
  LlmToolStepOptions,
  LlmToolTurn,
} from './llm-tools.types';
import { emptyBalanceError, LlmProviderError } from './llm-errors';
import type {
  LlmGenerateInput,
  LlmJsonResult,
  LlmTextResult,
  LlmTurn,
  LlmUsage,
} from './llm.types';

/**
 * Javob vaqti. Frontend 90 soniya kutadi, reja qadami esa tez bo'lishi
 * kerak — u yiqilsa kalit so'z zaxirasi bor.
 */
const TIMEOUT_TEXT_MS = 60_000;
const TIMEOUT_JSON_MS = 20_000;

/**
 * Server tomonidagi zaxira model (`fallbacks: "default"`) — xavfsizlik
 * klassifikatori so'rovni rad etsa API uni o'zi boshqa modelda qayta
 * ishlatadi. Faqat qo'llab-quvvatlaydigan modellarda yuboriladi: boshqasida
 * so'rov 400 bilan yiqiladi.
 */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const FALLBACK_MODELS = /^claude-(opus-5|fable-5-1|sonnet-5-5)/;
/** `effort` ni qabul qilmaydigan eski modellar (sozlamada tanlansa). */
const NO_EFFORT_MODELS = /^claude-(haiku-4|sonnet-4-5|3)/;

@Injectable()
export class AnthropicClient {
  private readonly logger = new Logger(AnthropicClient.name);
  private readonly clients = new Map<string, Anthropic>();

  async generateText(input: LlmGenerateInput): Promise<LlmTextResult> {
    const message = await this.create(input, {
      maxTokens: 16_000,
      // Tahlil javobi (katta chegara so'ralgan) chuqurroq o'ylansin; oddiy
      // savolga past effort yetadi va tezroq.
      effort: (input.maxOutputTokens ?? 0) > 2048 ? 'medium' : 'low',
      timeout: TIMEOUT_TEXT_MS,
      onText: input.stream?.onText,
    });
    const text = this.textOf(message);
    if (!text) {
      throw new ServiceUnavailableException('Claude bo‘sh javob qaytardi.');
    }
    return {
      text,
      provider: 'anthropic',
      model: message.model,
      tried: [message.model],
      usage: this.usageOf(message),
    };
  }

  async generateJson(input: LlmGenerateInput): Promise<LlmJsonResult> {
    const message = await this.create(input, {
      maxTokens: 4_000,
      effort: 'low',
      timeout: Math.max(input.timeoutMs ?? 0, TIMEOUT_JSON_MS),
      schema: input.responseSchema
        ? toJsonSchema(input.responseSchema)
        : undefined,
    });
    const text = this.textOf(message);
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new ServiceUnavailableException('Claude JSON javobi buzilgan.');
    }
    return {
      data,
      provider: 'anthropic',
      model: message.model,
      tried: [message.model],
      usage: this.usageOf(message),
    };
  }

  /**
   * Tool chaqiruvli suhbat (qo'lda loop). Har qadam oqim bilan; javob
   * `content` i O'ZGARMAY tarixga qaytadi (thinking bloklari ham). Server
   * zaxirasi o'rtada model almashtirsa — `fallback` blokidan oldingi
   * thinking/tool_use bloklari tashlanadi (rasmiy qoida).
   */
  openToolSession(
    input: LlmGenerateInput,
    tools: LlmToolSpec[],
  ): LlmToolSession {
    const model = input.llm.model;
    const withFallback = FALLBACK_MODELS.test(model);
    const messages: Anthropic.Beta.BetaMessageParam[] = this.messages(
      input.history ?? [],
      input.userText,
    );
    const toolDefs: Anthropic.Beta.BetaTool[] = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters,
    }));
    const api = () => this.client(input.llm.apiKey).beta.messages;

    return {
      step: async (
        replies: LlmToolReply[] | null,
        opts: LlmToolStepOptions,
      ): Promise<LlmToolTurn> => {
        if (replies?.length) {
          messages.push({
            role: 'user',
            content: replies.map((r) => ({
              type: 'tool_result' as const,
              tool_use_id: r.id,
              content: r.content,
              ...(r.isError ? { is_error: true } : {}),
            })),
          });
        }
        try {
          const stream = api().stream(
            {
              model,
              max_tokens: 16_000,
              system: [
                {
                  type: 'text',
                  text: input.systemInstruction,
                  cache_control: { type: 'ephemeral' },
                },
              ],
              messages,
              tools: toolDefs,
              // `none` — faqat `any`/`tool` 5.5 modellarida taqiqlangan.
              ...(opts.tools ? {} : { tool_choice: { type: 'none' as const } }),
              output_config: NO_EFFORT_MODELS.test(model)
                ? {}
                : {
                    effort:
                      (input.maxOutputTokens ?? 0) > 2048 ? 'medium' : 'low',
                  },
              ...(withFallback
                ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const }
                : {}),
            },
            { timeout: TIMEOUT_TEXT_MS },
          );
          if (opts.onText) {
            const onText = opts.onText;
            stream.on('text', (delta) => onText(delta));
          }
          const message = await stream.finalMessage();
          if (message.stop_reason === 'refusal') {
            throw new ServiceUnavailableException(
              'Claude bu savolga javob bermadi (xavfsizlik cheklovi). Savolni boshqacha bering.',
            );
          }
          messages.push({
            role: 'assistant',
            content: this.echoContent(message.content),
          });
          return {
            text: this.textOf(message),
            calls: message.content.flatMap((b) =>
              b.type === 'tool_use'
                ? [
                    {
                      id: b.id,
                      name: b.name,
                      args:
                        b.input && typeof b.input === 'object'
                          ? (b.input as Record<string, unknown>)
                          : {},
                    },
                  ]
                : [],
            ),
            model: message.model,
            usage: this.usageOf(message),
          };
        } catch (err) {
          throw this.translate(err);
        }
      },
    };
  }

  /** Zaxira chegarasidan oldingi thinking va tool_use bloklari qaytarilmaydi. */
  private echoContent(
    content: Anthropic.Beta.BetaContentBlock[],
  ): Anthropic.Beta.BetaContentBlockParam[] {
    const boundary = content
      .map((b) => b.type as string)
      .lastIndexOf('fallback');
    const dropBefore = new Set([
      'thinking',
      'redacted_thinking',
      'tool_use',
      'server_tool_use',
    ]);
    return content.filter(
      (b, i) => i >= boundary || !dropBefore.has(b.type as string),
    );
  }

  private async create(
    input: LlmGenerateInput,
    opts: {
      maxTokens: number;
      effort: 'low' | 'medium';
      timeout: number;
      schema?: Record<string, unknown>;
      /**
       * Berilsa javob oqim bilan olinadi. Server zaxirasi (`fallbacks`)
       * rad etilgan qisman matnni SAQLAB o'sha oqimda davom etadi, shuning
       * uchun bo'laklarni bekor qilish (`onReset`) kerak emas.
       */
      onText?: (delta: string) => void;
    },
  ): Promise<Anthropic.Beta.BetaMessage> {
    const model = input.llm.model;
    const withFallback = FALLBACK_MODELS.test(model);
    try {
      const params = {
        model,
        max_tokens: opts.maxTokens,
        // Tizim ko'rsatmasi har so'rovda bir xil — kesh narxni kamaytiradi.
        system: [
          {
            type: 'text',
            text: input.systemInstruction,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: this.messages(input.history ?? [], input.userText),
        output_config: {
          ...(NO_EFFORT_MODELS.test(model) ? {} : { effort: opts.effort }),
          ...(opts.schema
            ? { format: { type: 'json_schema', schema: opts.schema } }
            : {}),
        },
        ...(withFallback
          ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const }
          : {}),
      } satisfies Anthropic.Beta.MessageCreateParamsNonStreaming;
      const api = this.client(input.llm.apiKey).beta.messages;
      let message: Anthropic.Beta.BetaMessage;
      if (opts.onText) {
        const onText = opts.onText;
        const stream = api.stream(params, { timeout: opts.timeout });
        stream.on('text', (delta) => onText(delta));
        message = await stream.finalMessage();
      } else {
        message = await api.create(params, { timeout: opts.timeout });
      }
      if (message.stop_reason === 'refusal') {
        throw new ServiceUnavailableException(
          'Claude bu savolga javob bermadi (xavfsizlik cheklovi). Savolni boshqacha bering.',
        );
      }
      return message;
    } catch (err) {
      throw this.translate(err);
    }
  }

  /** Suhbat `user` bilan boshlanishi shart — oldidagi javoblar tashlanadi. */
  private messages(
    history: LlmTurn[],
    userText: string,
  ): Anthropic.Beta.BetaMessageParam[] {
    const turns = [...history];
    while (turns.length && turns[0].role !== 'user') turns.shift();
    return [
      ...turns.map((t) => ({ role: t.role, content: t.text })),
      { role: 'user' as const, content: userText },
    ];
  }

  private textOf(message: Anthropic.Beta.BetaMessage): string {
    return message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('')
      .trim();
  }

  private usageOf(message: Anthropic.Beta.BetaMessage): LlmUsage {
    const u = message.usage;
    return {
      inputTokens:
        u.input_tokens +
        (u.cache_creation_input_tokens ?? 0) +
        (u.cache_read_input_tokens ?? 0),
      outputTokens: u.output_tokens,
      cachedInputTokens: u.cache_read_input_tokens ?? 0,
      cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    };
  }

  private client(apiKey: string): Anthropic {
    let client = this.clients.get(apiKey);
    if (!client) {
      // Kalit almashsa eski mijozlar to'planib qolmasin.
      if (this.clients.size > 4) this.clients.clear();
      client = new Anthropic({ apiKey, maxRetries: 1 });
      this.clients.set(apiKey, client);
    }
    return client;
  }

  private translate(err: unknown): Error {
    if (err instanceof ServiceUnavailableException) return err;
    if (
      err instanceof Anthropic.AuthenticationError ||
      err instanceof Anthropic.PermissionDeniedError
    ) {
      return new LlmProviderError(
        'Claude API kaliti noto‘g‘ri yoki ruxsat yo‘q. Yangi kalit kiriting.',
        'auth',
      );
    }
    if (err instanceof Anthropic.NotFoundError) {
      return new LlmProviderError(
        'Claude modeli topilmadi. Sozlamadagi model nomini tekshiring.',
        'model',
      );
    }
    if (err instanceof Anthropic.RateLimitError) {
      return new LlmProviderError(
        'Claude so‘rov chegarasiga yetdi. Birozdan keyin qayta urinib ko‘ring.',
        'quota',
      );
    }
    // Pul tugaganda Claude 400 qaytaradi («credit balance is too low»).
    if (
      err instanceof Anthropic.APIError &&
      (err.status === 402 || /credit balance/i.test(err.message))
    ) {
      return emptyBalanceError();
    }
    if (err instanceof Anthropic.APIConnectionTimeoutError) {
      return new ServiceUnavailableException('Claude javob bermadi (timeout).');
    }
    if (err instanceof Anthropic.APIError) {
      this.logger.warn(`Claude xato ${err.status}: ${err.message}`);
      return new ServiceUnavailableException(
        `Claude xatosi (${err.status ?? 'tarmoq'}). Keyinroq urinib ko‘ring.`,
      );
    }
    this.logger.error('Claude kutilmagan xato', err);
    return new ServiceUnavailableException('Claude bilan bog‘lanib bo‘lmadi.');
  }
}
