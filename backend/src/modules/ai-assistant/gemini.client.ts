import { Injectable, Logger } from '@nestjs/common';
import { LlmProviderError, type LlmFailureReason } from './llm/llm-errors';
import type { LlmTextStream, LlmTurn, LlmUsage } from './llm/llm.types';
import type {
  LlmToolReply,
  LlmToolSession,
  LlmToolSpec,
  LlmToolStepOptions,
  LlmToolTurn,
} from './llm/llm-tools.types';
import { sseData } from './llm/sse-data';
import { estimateEmbedTokens, recordEmbedUsage } from './llm/llm-meter';

export type GeminiTurn = LlmTurn;

export type GeminiGenerateInput = {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userText: string;
  /** Oldingi suhbat (ixtiyoriy) — multi-turn kontekst uchun. */
  history?: GeminiTurn[];
  /** generateJson: Gemini tuzilmali chiqish sxemasi (OpenAPI to‘plami). */
  responseSchema?: Record<string, unknown>;
  /** generateText: javob uzunligi chegarasi (tahlil javobi oddiysidan uzun). */
  maxOutputTokens?: number;
  /** generateText: javob bo'lak-bo'lak (`streamGenerateContent`). */
  stream?: LlmTextStream;
  /** generateJson: bitta modelni kutish (ms); bo'sh — 12 s (reja, amal). */
  timeoutMs?: number;
  /** generateJson: 3 tadan keyingi modellarni shu vaqt (ms) ichida sinash. */
  loopBudgetMs?: number;
  /** generateJson: Gemini 3 modellarida kam «o'ylash» (tezroq, arzonroq). */
  lowThinking?: boolean;
};

export type GeminiGenerateResult = {
  text: string;
  model: string;
  tried: string[];
  usage: LlmUsage | null;
};

export type GeminiJsonResult = {
  data: unknown;
  model: string;
  tried: string[];
  usage: LlmUsage | null;
};

type GeminiUsageMetadata = {
  promptTokenCount?: number;
  /** `promptTokenCount` ichidan keshdan o'qilgani (yashirin kesh). */
  cachedContentTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
};

/** Model javobidagi qism — tarixga O'ZGARMAY qaytariladi. */
type GeminiPart = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: {
    id?: string;
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    id?: string;
    name: string;
    response: Record<string, unknown>;
  };
};

type GeminiContent = { role: string; parts: GeminiPart[] };

type GeminiErrorBody = {
  error?: {
    message?: string;
    status?: string;
    code?: number;
  };
};

/** Static zaxira — faqat listModels bo‘sh qaytsa. */
const STATIC_FALLBACK_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
] as const;

/**
 * Embedding modeli — semantik qidiruv uchun. `gemini-embedding-2` `taskType`
 * ni qabul qilmaydi (vazifa matn prefiksi bilan beriladi), shuning uchun
 * `taskType` bilan ishlaydigan 001 tanlangan.
 */
export const EMBEDDING_MODEL = 'gemini-embedding-001';

/** Tarmoq kutish chegaralari (ms) — osilib qolgan so‘rov UI ni bloklamasin. */
const TIMEOUT_LIST_MODELS = 8_000;
const TIMEOUT_EMBED = 10_000;
const TIMEOUT_GENERATE = 25_000;
/**
 * Oqimda vaqt BO'LAKLAR orasida o'lchanadi (25 s jimlik — uzilgan), umumiy
 * chegara esa uzunroq: matn kelib turgan uzun tahlilni 25 s da kesish
 * ko'rinib turgan javobni yo'qotardi.
 */
const TIMEOUT_STREAM_TOTAL = 75_000;
const TIMEOUT_GENERATE_JSON = 12_000;

/** Bitta so‘rovda sinaladigan maksimal model soni va umumiy vaqt byudjeti. */
const MAX_MODEL_ATTEMPTS = 4;
const MODEL_LOOP_BUDGET_MS = 40_000;

/** listModels keshi — har generate uchun qayta so‘ralmasin. */
const MODELS_CACHE_TTL_MS = 10 * 60_000;
const MODELS_CACHE_TTL_EMPTY_MS = 30_000;

@Injectable()
export class GeminiClient {
  private readonly logger = new Logger(GeminiClient.name);

  /** apiKey → model ro‘yxati (TTL bilan) + parallel so‘rovlarni birlashtirish. */
  private readonly modelsCache = new Map<
    string,
    { models: string[]; expiresAt: number }
  >();
  private readonly modelsInflight = new Map<string, Promise<string[]>>();

  /**
   * 1) Sozlangan model
   * 2) Google listModels dagi Flash (lite emas) modeller
   * 3) Static zaxira
   */
  async generateText(
    input: GeminiGenerateInput,
  ): Promise<GeminiGenerateResult> {
    const preferred = this.normalizeModel(input.model);
    const available = await this.listGenerateModels(input.apiKey);
    const candidates = this.buildCandidateModels(preferred, available);

    if (candidates.length === 0) {
      throw new LlmProviderError(
        'Gemini kaliti model ro‘yxatini bermadi. Kalitni qayta yarating yoki AI Studio da Billing yoqing.',
        'auth',
      );
    }

    const tried: string[] = [];
    const errors: string[] = [];
    const deadline = Date.now() + MODEL_LOOP_BUDGET_MS;

    for (const model of candidates) {
      if (tried.length > 0 && Date.now() > deadline) {
        errors.push('vaqt byudjeti tugadi');
        break;
      }
      tried.push(model);
      const attempt = input.stream
        ? await this.tryGenerateStream({ ...input, model }, input.stream)
        : await this.tryGenerate({ ...input, model });
      // Yarim yo'lda yiqildi — ekrandagi bo'laklar keyingi model bilan
      // qaytadan yoziladi.
      if (!attempt.ok && 'emitted' in attempt && attempt.emitted) {
        input.stream?.onReset();
      }
      if (attempt.ok) {
        if (model !== preferred) {
          this.logger.warn(
            `Gemini: "${preferred}" ishlamadi, ishlagan model: "${model}"`,
          );
        }
        return { text: attempt.text, model, tried, usage: attempt.usage };
      }

      const short = `${model}: ${attempt.status} ${this.shortMsg(attempt.message)}`;
      errors.push(short);
      this.logger.warn(`Gemini model xato — ${short}`);

      if (attempt.status === 401 || attempt.status === 403) {
        throw new LlmProviderError(
          'Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q. Yangi kalit yarating va qayta saqlang.',
          'auth',
        );
      }
    }

    const summary = errors.slice(0, 4).join(' | ');
    const has429 = errors.some((e) => e.includes(': 429 '));
    const hasKeyIssue = errors.some(
      (e) => e.includes('API key') || e.includes(': 400 '),
    );

    let advice =
      'AI Studio da yangi Project ochib yangi key oling yoki Billing yoqing.';
    if (has429) {
      advice =
        'Free tier kvotasi (project bo‘yicha) tugagan yoki 0. Yangi Google Project + yangi key yoki Billing majburiy — yangi key shu project ichida yetarli emas.';
    } else if (hasKeyIssue) {
      advice = 'Kalit yoki model nomi noto‘g‘ri. To‘liq yangi key saqlang.';
    }

    throw new LlmProviderError(
      `Hech qaysi Gemini model javob bermadi. Sinab ko‘rildi (${tried.length}): ${tried.slice(0, 6).join(', ')}${tried.length > 6 ? '…' : ''}. ${summary}. ${advice}`,
      geminiFailureReason(errors),
    );
  }

  /** JSON javob — tool rejalashtirish va strukturali chiqish uchun. */
  async generateJson(input: GeminiGenerateInput): Promise<GeminiJsonResult> {
    const preferred = this.normalizeModel(input.model);
    const available = await this.listGenerateModels(input.apiKey);
    const candidates = this.buildCandidateModels(preferred, available);

    if (candidates.length === 0) {
      throw new LlmProviderError(
        'Gemini kaliti model ro‘yxatini bermadi.',
        'auth',
      );
    }

    const tried: string[] = [];
    const errors: string[] = [];

    // Reja qadami ixtiyoriy, lekin u yiqilsa javob raqamsiz qoladi.
    // Sozlangan model kvotaga tiqilsa keyingisi ishlashi uchun 3 ta urinish —
    // ko‘prog‘i foydalanuvchini bekorga kuttiradi (zaxira reja baribir bor).
    // `loopBudgetMs` berilsa (mijoz boti) — 3 tadan keyin ham vaqt
    // yetguncha keyingi modellar: bepul tarifda kvota MODEL bo'yicha, 3 ta
    // model 429/404 bersa ham boshqasi ishlaydi (xodim chati `generateText`
    // shunday qiladi va ishlaganda bot «Tushunmadim» der edi).
    const loopDeadline = Date.now() + (input.loopBudgetMs ?? 0);
    for (const [i, model] of candidates.entries()) {
      if (i >= 3 && Date.now() > loopDeadline) break;
      tried.push(model);
      const attempt = await this.tryGenerateJson({ ...input, model });
      if (attempt.ok) {
        return { data: attempt.data, model, tried, usage: attempt.usage };
      }
      errors.push(
        `${model}: ${attempt.status} ${this.shortMsg(attempt.message)}`,
      );
      if (attempt.status === 401 || attempt.status === 403) {
        throw new LlmProviderError(
          'Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q.',
          'auth',
        );
      }
    }

    throw new LlmProviderError(
      `Gemini JSON javob bermadi: ${errors.slice(0, 4).join(' | ')}`,
      geminiFailureReason(errors),
    );
  }

  /**
   * Kalit uchun mavjud modellar. Natija keshlanadi (TTL) — har generate
   * oldidan Google ga qo‘shimcha so‘rov ketmasin. Bo‘sh natija qisqa keshlanadi.
   */
  async listGenerateModels(apiKey: string): Promise<string[]> {
    const cached = this.modelsCache.get(apiKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.models;
    }

    const inflight = this.modelsInflight.get(apiKey);
    if (inflight) return inflight;

    const promise = this.fetchGenerateModels(apiKey)
      .then((models) => {
        // Kalit almashsa eski yozuvlar to‘planib qolmasin.
        if (this.modelsCache.size > 4) this.modelsCache.clear();
        this.modelsCache.set(apiKey, {
          models,
          expiresAt:
            Date.now() +
            (models.length > 0
              ? MODELS_CACHE_TTL_MS
              : MODELS_CACHE_TTL_EMPTY_MS),
        });
        return models;
      })
      .finally(() => {
        this.modelsInflight.delete(apiKey);
      });

    this.modelsInflight.set(apiKey, promise);
    return promise;
  }

  private async fetchGenerateModels(apiKey: string): Promise<string[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_LIST_MODELS),
      });
      const raw = (await response.json().catch(() => null)) as {
        models?: Array<{
          name?: string;
          supportedGenerationMethods?: string[];
        }>;
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        this.logger.warn(
          `listModels HTTP ${response.status}: ${raw?.error?.message || ''}`,
        );
        return [];
      }

      return (raw?.models ?? [])
        .filter((m) =>
          (m.supportedGenerationMethods ?? []).includes('generateContent'),
        )
        .map((m) => this.normalizeModel(m.name || ''))
        .filter(Boolean);
    } catch (err) {
      this.logger.error('listModels xato', err);
      return [];
    }
  }

  /**
   * Matnlar uchun embedding vektorlarini qaytaradi (semantik qidiruv).
   * Xato bo‘lsa bo‘sh massiv — chaqiruvchi leksik qidiruvga qaytadi.
   * `meter: false` — platformaning umumiy ishi (bilim bazasi indeksi),
   * savol bergan korxona hisobiga yozilmaydi.
   */
  async embedTexts(
    apiKey: string,
    texts: string[],
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' = 'RETRIEVAL_DOCUMENT',
    opts: { meter?: boolean; model?: string } = {},
  ): Promise<number[][]> {
    if (texts.length === 0) return [];
    const modelName = opts.model?.trim() || EMBEDDING_MODEL;
    const model = `models/${modelName}`;
    const url = `https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents?key=${encodeURIComponent(apiKey)}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_EMBED),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model,
            content: { parts: [{ text }] },
            taskType,
          })),
        }),
      });

      const raw = (await response.json().catch(() => null)) as {
        embeddings?: Array<{ values?: number[] }>;
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        this.logger.warn(
          `embed HTTP ${response.status}: ${raw?.error?.message || ''}`,
        );
        return [];
      }

      const out = (raw?.embeddings ?? []).map((e) => e.values ?? []);
      if (out.length !== texts.length || out.some((v) => v.length === 0)) {
        this.logger.warn('embed: vektorlar soni mos kelmadi yoki bo‘sh');
        return [];
      }
      if (opts.meter !== false) {
        recordEmbedUsage(estimateEmbedTokens(texts), modelName);
      }
      return out;
    } catch (err) {
      this.logger.error('embed xato', err);
      return [];
    }
  }

  async embedText(
    apiKey: string,
    text: string,
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' = 'RETRIEVAL_QUERY',
  ): Promise<number[] | null> {
    const [vec] = await this.embedTexts(apiKey, [text], taskType);
    return vec ?? null;
  }

  /**
   * Ovoz → matn. Inline audio (base64) + qisqa ko‘rsatma.
   * Javob faqat transcript — izohsiz.
   */
  async transcribeAudio(input: {
    apiKey: string;
    model: string;
    mimeType: string;
    base64: string;
    localeHint: string;
    /** Boshqa topshiriq (rasm tavsifi) — transkript ko'rsatmasi o'rniga. */
    prompt?: string;
  }): Promise<GeminiGenerateResult> {
    const preferred = this.normalizeModel(input.model);
    const available = await this.listGenerateModels(input.apiKey);
    const candidates = this.buildCandidateModels(preferred, available);
    if (candidates.length === 0) {
      throw new LlmProviderError(
        'Gemini kaliti model ro‘yxatini bermadi. Kalitni qayta yarating.',
        'auth',
      );
    }

    const prompt =
      input.prompt ??
      'Transcribe the speech in this audio to plain text. ' +
      `${input.localeHint} ` +
      'Return ONLY the transcript — no quotes, labels, or commentary. ' +
      'If there is no speech, return an empty string.';

    const tried: string[] = [];
    const errors: string[] = [];
    const deadline = Date.now() + MODEL_LOOP_BUDGET_MS;

    for (const model of candidates) {
      if (tried.length > 0 && Date.now() > deadline) {
        errors.push('vaqt byudjeti tugadi');
        break;
      }
      tried.push(model);
      const attempt = await this.tryTranscribe({
        apiKey: input.apiKey,
        model,
        mimeType: input.mimeType,
        base64: input.base64,
        prompt,
      });
      if (attempt.ok) {
        if (model !== preferred) {
          this.logger.warn(
            `Gemini STT: "${preferred}" ishlamadi, ishlagan: "${model}"`,
          );
        }
        return { text: attempt.text, model, tried, usage: attempt.usage };
      }
      const short = `${model}: ${attempt.status} ${this.shortMsg(attempt.message)}`;
      errors.push(short);
      this.logger.warn(`Gemini STT xato — ${short}`);
      if (attempt.status === 401 || attempt.status === 403) {
        throw new LlmProviderError(
          'Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q.',
          'auth',
        );
      }
    }

    throw new LlmProviderError(
      `Ovozni matnga aylantirib bo‘lmadi. ${errors.slice(0, 3).join(' | ')}`,
      geminiFailureReason(errors),
    );
  }

  /**
   * Matn → ovoz (TTS): `generateContent` + `responseModalities: ["AUDIO"]`.
   * Javob — xom PCM (`audio/L16`), brauzer uni to‘g‘ridan-to‘g‘ri
   * o‘ynata olmaydi, shuning uchun WAV sarlavhasi bilan o‘raladi.
   * Hisob: Azure TTS bilan bir xil kelishuv — `inputTokens` ≈ belgi soni
   * (narx vazifaga bog‘langan, provayder almashgunda birligi o‘zgarmasin).
   */
  async speak(input: {
    apiKey: string;
    model: string;
    text: string;
    voice: string;
  }): Promise<{
    audio: Buffer;
    contentType: string;
    model: string;
    usage: LlmUsage;
  }> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(input.model)}:generateContent?key=${encodeURIComponent(input.apiKey)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_GENERATE),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: input.text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: input.voice } },
            },
          },
        }),
      });
    } catch (err) {
      this.logger.warn(
        this.isTimeout(err)
          ? 'Gemini TTS: timeout'
          : 'Gemini TTS: tarmoq xatosi',
      );
      throw new LlmProviderError(
        this.isTimeout(err)
          ? 'Gemini TTS vaqt tugadi (timeout).'
          : 'Gemini TTS javob bermadi (tarmoq xatosi).',
        'other',
        this.isTimeout(err) ? 'timeout' : 'network',
      );
    }

    const raw = (await response.json().catch(() => null)) as
      | (GeminiErrorBody & {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { data?: string; mimeType?: string };
              }>;
            };
          }>;
        })
      | null;

    if (!response.ok) {
      // Xabar o'zbekcha qoladi: Gemini xato matni inglizcha keladi, uni
      // to'g'ridan-to'g'ri qo'shmasdan status kodidan aniq sabab aytiladi.
      if (response.status === 401 || response.status === 403) {
        throw new LlmProviderError(
          'Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q.',
          'auth',
          'auth',
        );
      }
      if (response.status === 429) {
        throw new LlmProviderError(
          'Gemini kvotasi yoki limiti tugagan — AI Studio hisobini tekshiring.',
          'quota',
          'quota',
        );
      }
      if (response.status === 404) {
        throw new LlmProviderError(
          'Gemini modeli topilmadi — model nomini tekshiring.',
          'model',
          'model',
        );
      }
      throw new LlmProviderError(
        `Gemini TTS so‘rovi bajarilmadi (${response.status}).`,
        'other',
      );
    }

    const part = raw?.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data,
    );
    const b64 = part?.inlineData?.data;
    if (!b64) {
      throw new LlmProviderError(
        'Gemini TTS bo‘sh audio qaytardi.',
        'other',
        'empty',
      );
    }
    const pcm = Buffer.from(b64, 'base64');
    if (!pcm.length) {
      throw new LlmProviderError(
        'Gemini TTS bo‘sh audio qaytardi.',
        'other',
        'empty',
      );
    }
    // Gemini ovozni allaqachon WAV (RIFF…) qilib qaytaradi — shunda uni
    // O'ZGARTIRMASDAN qaytaramiz. `===` Buffer'larni referensiya bo'yicha
    // solishtiradi (har doim false) va WAV ikki marta o'ralardi: ichki RIFF
    // sarlavhasi «sample» sifatida o'qilib, oxirida shovqin chiqardi.
    // `.equals()` mazmunni solishtiradi. Xom PCM (audio/L16) bo'lsa — o'raymiz.
    const rateMatch = /rate=(\d+)/.exec(part?.inlineData?.mimeType ?? '');
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24_000;
    const audio = pcm.subarray(0, 4).equals(Buffer.from('RIFF'))
      ? pcm
      : pcmToWav(pcm, sampleRate);

    return {
      audio,
      contentType: 'audio/wav',
      model: input.model,
      usage: { inputTokens: input.text.length, outputTokens: 0 },
    };
  }

  private async tryTranscribe(input: {
    apiKey: string;
    model: string;
    mimeType: string;
    base64: string;
    prompt: string;
  }): Promise<
    | { ok: true; text: string; usage: LlmUsage | null }
    | { ok: false; status: number; message: string }
  > {
    const model = encodeURIComponent(input.model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(input.apiKey)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_GENERATE),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: input.mimeType,
                    data: input.base64,
                  },
                },
                { text: input.prompt },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 1024,
            // Diktovka: standart o'ylash bilan 3 soniyalik ovoz ~19 soniya
            // kuttirardi; matnni o'girishga uzoq o'ylash kerak emas.
            ...(/^gemini-3/.test(input.model)
              ? { thinkingConfig: { thinkingLevel: 'low' } }
              : {}),
          },
        }),
      });
    } catch (err) {
      const timedOut = this.isTimeout(err);
      return {
        ok: false,
        status: 0,
        message: timedOut ? 'Vaqt tugadi (timeout)' : 'Tarmoq xatosi',
      };
    }

    const raw = (await response.json().catch(() => null)) as
      | (GeminiErrorBody & {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
          usageMetadata?: GeminiUsageMetadata;
        })
      | null;

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: raw?.error?.message || response.statusText,
      };
    }

    const text = (raw?.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text || '')
      .join('')
      .trim();

    // Bo‘sh audio — muvaffaqiyat (bo‘sh matn), model xatosi emas.
    return { ok: true, text, usage: this.usageOf(raw?.usageMetadata) };
  }

  private async tryGenerate(
    input: GeminiGenerateInput,
  ): Promise<
    | { ok: true; text: string; usage: LlmUsage | null }
    | { ok: false; status: number; message: string }
  > {
    const model = encodeURIComponent(input.model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(input.apiKey)}`;

    const contents = [
      ...(input.history ?? []).map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts: [{ text: input.userText }] },
    ];

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_GENERATE),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: input.systemInstruction }],
          },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: input.maxOutputTokens ?? 2048,
          },
        }),
      });
    } catch (err) {
      const timedOut = this.isTimeout(err);
      this.logger.error(
        timedOut ? 'Gemini javob bermadi (timeout)' : 'Gemini tarmoq xatosi',
        err,
      );
      return {
        ok: false,
        status: 0,
        message: timedOut ? 'Vaqt tugadi (timeout)' : 'Tarmoq xatosi',
      };
    }

    const raw = (await response.json().catch(() => null)) as
      | (GeminiErrorBody & {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
          usageMetadata?: GeminiUsageMetadata;
        })
      | null;

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: raw?.error?.message || response.statusText,
      };
    }

    const text = raw?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!text) {
      return { ok: false, status: 502, message: 'Bo‘sh javob' };
    }

    return { ok: true, text, usage: this.usageOf(raw?.usageMetadata) };
  }

  /**
   * `tryGenerate` ning oqimli nusxasi (`alt=sse`): har bo'lak darhol
   * `onText` ga. `emitted` — xato bo'lsa ham ekranga matn chiqqanmi
   * (chaqiruvchi uni bekor qiladi).
   */
  private async tryGenerateStream(
    input: GeminiGenerateInput,
    stream: LlmTextStream,
  ): Promise<
    | { ok: true; text: string; usage: LlmUsage | null }
    | { ok: false; status: number; message: string; emitted: boolean }
  > {
    const result = await this.streamParts(
      input.apiKey,
      input.model,
      {
        systemInstruction: { parts: [{ text: input.systemInstruction }] },
        contents: this.contentsOf(input),
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: input.maxOutputTokens ?? 2048,
        },
      },
      stream.onText,
    );
    if (!result.ok) return result;
    const text = result.text.trim();
    if (!text) {
      return { ok: false, status: 502, message: 'Bo‘sh javob', emitted: false };
    }
    return { ok: true, text, usage: result.usage };
  }

  private contentsOf(input: GeminiGenerateInput): GeminiContent[] {
    return [
      ...(input.history ?? []).map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts: [{ text: input.userText }] },
    ];
  }

  /**
   * Bitta oqimli so'rov: matn bo'laklari `onText` ga, model QISMLARI esa
   * tarixga qaytarish uchun to'planadi (thought signature bilan —
   * Gemini 3 uni o'zgarmay qaytarishni talab qiladi, aks holda 400).
   * Ketma-ket matn qismlari bittaga qo'shiladi, signature saqlanadi.
   * Vaqt bo'laklar ORASIDA o'lchanadi (25 s jimlik), jami — 75 s.
   */
  private async streamParts(
    apiKey: string,
    model: string,
    body: Record<string, unknown>,
    onText?: (delta: string) => void,
  ): Promise<
    | {
        ok: true;
        text: string;
        parts: GeminiPart[];
        usage: LlmUsage | null;
      }
    | { ok: false; status: number; message: string; emitted: boolean }
  > {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const total = setTimeout(() => controller.abort(), TIMEOUT_STREAM_TOTAL);
    let idle = setTimeout(() => controller.abort(), TIMEOUT_GENERATE);
    const touch = () => {
      clearTimeout(idle);
      idle = setTimeout(() => controller.abort(), TIMEOUT_GENERATE);
    };

    let text = '';
    const parts: GeminiPart[] = [];
    const addPart = (part: GeminiPart) => {
      const last = parts[parts.length - 1];
      if (
        part.text !== undefined &&
        !part.functionCall &&
        last &&
        last.text !== undefined &&
        !last.functionCall &&
        !!last.thought === !!part.thought
      ) {
        last.text += part.text;
        if (part.thoughtSignature)
          last.thoughtSignature = part.thoughtSignature;
        return;
      }
      parts.push({ ...part });
    };

    try {
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } catch (err) {
        const timedOut = controller.signal.aborted || this.isTimeout(err);
        this.logger.error(
          timedOut ? 'Gemini javob bermadi (timeout)' : 'Gemini tarmoq xatosi',
          err,
        );
        return {
          ok: false,
          status: 0,
          message: timedOut ? 'Vaqt tugadi (timeout)' : 'Tarmoq xatosi',
          emitted: false,
        };
      }

      if (!response.ok || !response.body) {
        const raw = (await response
          .json()
          .catch(() => null)) as GeminiErrorBody | null;
        return {
          ok: false,
          status: response.status,
          message: raw?.error?.message || response.statusText,
          emitted: false,
        };
      }

      let usage: LlmUsage | null = null;
      try {
        for await (const data of sseData(response.body)) {
          touch();
          let chunk: GeminiErrorBody & {
            candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
            usageMetadata?: GeminiUsageMetadata;
          };
          try {
            chunk = JSON.parse(data) as typeof chunk;
          } catch {
            continue;
          }
          if (chunk.error?.message) {
            return {
              ok: false,
              status: 502,
              message: chunk.error.message,
              emitted: text.length > 0,
            };
          }
          if (chunk.usageMetadata) usage = this.usageOf(chunk.usageMetadata);
          for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
            addPart(part);
            if (part.thought || !part.text) continue;
            // Javob boshidagi bo'sh qatorlar ekranga chiqmasin (`trim` kabi).
            const piece = text ? part.text : part.text.trimStart();
            if (piece) {
              text += piece;
              onText?.(piece);
            }
          }
        }
      } catch (err) {
        const timedOut = controller.signal.aborted || this.isTimeout(err);
        this.logger.warn(
          `Gemini oqimi uzildi${timedOut ? ' (timeout)' : ''}: ${String(err)}`,
        );
        return {
          ok: false,
          status: 0,
          message: timedOut ? 'Vaqt tugadi (timeout)' : 'Oqim uzildi',
          emitted: text.length > 0,
        };
      }
      return { ok: true, text, parts, usage };
    } finally {
      clearTimeout(total);
      clearTimeout(idle);
    }
  }

  /**
   * Function calling suhbati. Birinchi qadamda model zaxirasi ishlaydi
   * (sozlangani ishlamasa keyingisi, `generateText` kabi); javob bergan
   * model keyin QOTADI — thought signature boshqa modelda yaroqsiz.
   */
  openToolSession(
    input: GeminiGenerateInput,
    tools: LlmToolSpec[],
  ): LlmToolSession {
    const contents = this.contentsOf(input);
    const declarations = tools.map((t) => ({
      name: t.name,
      description: t.description,
      ...(Object.keys(t.parameters.properties).length
        ? { parameters: t.parameters }
        : {}),
    }));
    let pinned: string | null = null;
    const tried: string[] = [];

    const request = (allowTools: boolean, requireTool = false) => ({
      systemInstruction: { parts: [{ text: input.systemInstruction }] },
      contents,
      tools: [{ functionDeclarations: declarations }],
      toolConfig: {
        functionCallingConfig: {
          mode: !allowTools ? 'NONE' : requireTool ? 'ANY' : 'AUTO',
        },
      },
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: input.maxOutputTokens ?? 2048,
      },
    });

    return {
      step: async (
        replies: LlmToolReply[] | null,
        opts: LlmToolStepOptions,
      ): Promise<LlmToolTurn> => {
        if (replies?.length) {
          contents.push({
            role: 'user',
            parts: replies.map((r) => ({
              functionResponse: {
                id: r.id,
                name: r.name,
                response: r.isError
                  ? { error: r.content }
                  : { result: r.content },
              },
            })),
          });
        }

        let candidates: string[];
        if (pinned) {
          candidates = [pinned];
        } else {
          const preferred = this.normalizeModel(input.model);
          const available = await this.listGenerateModels(input.apiKey);
          candidates = this.buildCandidateModels(preferred, available);
          if (candidates.length === 0) {
            throw new LlmProviderError(
              'Gemini kaliti model ro‘yxatini bermadi. Kalitni qayta yarating yoki AI Studio da Billing yoqing.',
              'auth',
            );
          }
        }

        const errors: string[] = [];
        const deadline = Date.now() + MODEL_LOOP_BUDGET_MS;
        for (const model of candidates) {
          if (errors.length > 0 && Date.now() > deadline) break;
          tried.push(model);
          let emitted = false;
          const result = await this.streamParts(
            input.apiKey,
            model,
            request(opts.tools, opts.requireTool),
            (d) => {
              emitted = true;
              opts.onText?.(d);
            },
          );
          if (result.ok) {
            pinned = model;
            contents.push({ role: 'model', parts: result.parts });
            const calls = result.parts.flatMap((p, i) =>
              p.functionCall
                ? [
                    {
                      id: p.functionCall.id || `call_${contents.length}_${i}`,
                      name: p.functionCall.name,
                      args: p.functionCall.args ?? {},
                    },
                  ]
                : [],
            );
            if (!calls.length && !result.text.trim()) {
              throw new LlmProviderError(
                'Gemini bo‘sh javob qaytardi.',
                'other',
              );
            }
            return {
              text: result.text.trim(),
              calls,
              model,
              usage: result.usage,
            };
          }
          const short = `${model}: ${result.status} ${this.shortMsg(result.message)}`;
          errors.push(short);
          this.logger.warn(`Gemini tool qadami xato — ${short}`);
          if (result.status === 401 || result.status === 403) {
            throw new LlmProviderError(
              'Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q. Yangi kalit yarating va qayta saqlang.',
              'auth',
            );
          }
          // Matn chiqib ulgurgan yoki model qotgan — boshqa modelga o'tilmaydi.
          if (emitted || pinned) break;
        }
        throw new LlmProviderError(
          `Gemini tool qadami bajarilmadi: ${errors.slice(0, 3).join(' | ')}`,
          geminiFailureReason(errors),
        );
      },
    };
  }

  private async tryGenerateJson(
    input: GeminiGenerateInput,
  ): Promise<
    | { ok: true; data: unknown; usage: LlmUsage | null }
    | { ok: false; status: number; message: string }
  > {
    const model = encodeURIComponent(input.model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(input.apiKey)}`;

    const contents = [
      ...(input.history ?? []).map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts: [{ text: input.userText }] },
    ];

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(input.timeoutMs ?? TIMEOUT_GENERATE_JSON),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: input.systemInstruction }],
          },
          contents,
          generationConfig: {
            temperature: 0.1,
            // Chaqiruvchi bermasa 512 (reja, amal). Mijoz boti uzunroq
            // o'zbekcha javob yozadi — 512 da JSON kesilib «parse xato».
            maxOutputTokens: input.maxOutputTokens ?? 512,
            responseMimeType: 'application/json',
            ...(input.responseSchema
              ? { responseSchema: input.responseSchema }
              : {}),
            // Faqat Gemini 3 da bor (2.x boshqa maydon kutadi — 400 bo'lardi).
            // Sinalgan: o'ylash tokeni ~3 marta kam, javob tezroq.
            ...(input.lowThinking && /^gemini-3/.test(input.model)
              ? { thinkingConfig: { thinkingLevel: 'low' } }
              : {}),
          },
        }),
      });
    } catch (err) {
      const timedOut = this.isTimeout(err);
      this.logger.error(
        timedOut ? 'Gemini JSON timeout' : 'Gemini JSON tarmoq xatosi',
        err,
      );
      return {
        ok: false,
        status: 0,
        message: timedOut ? 'Vaqt tugadi (timeout)' : 'Tarmoq xatosi',
      };
    }

    const raw = (await response.json().catch(() => null)) as
      | (GeminiErrorBody & {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
          usageMetadata?: GeminiUsageMetadata;
        })
      | null;

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: raw?.error?.message || response.statusText,
      };
    }

    const text = raw?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!text) {
      return { ok: false, status: 502, message: 'Bo‘sh JSON javob' };
    }

    try {
      return {
        ok: true,
        data: JSON.parse(text),
        usage: this.usageOf(raw?.usageMetadata),
      };
    } catch {
      return { ok: false, status: 502, message: 'JSON parse xato' };
    }
  }

  private buildCandidateModels(
    preferred: string,
    available: string[],
  ): string[] {
    const scored = available
      .map((name) => ({ name, score: this.modelPreferScore(name) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.name);

    // Sozlangan model Google ro‘yxatida yo‘q bo‘lsa (o‘chirilgan model bazada
    // qolgan) — uni sinamaymiz: har so‘rov 404 bilan urinish va vaqt yeyardi.
    const preferredListed =
      available.length === 0 || available.includes(preferred);
    if (!preferredListed) {
      this.logger.warn(
        `Gemini: sozlangan "${preferred}" kalit ro‘yxatida yo‘q — o‘tkazib yuborildi`,
      );
    }

    // Prefer: configured → high-score available → rest available (cap) → static
    const list = [
      ...(preferredListed ? [preferred] : []),
      ...scored,
      ...available.slice(0, 12),
      ...STATIC_FALLBACK_MODELS,
    ];

    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of list) {
      const n = this.normalizeModel(m);
      if (!n || seen.has(n)) continue;
      seen.add(n);
      out.push(n);
      if (out.length >= MAX_MODEL_ATTEMPTS) break;
    }
    return out;
  }

  /** Fikrlash tokenlari ham chiqish sifatida hisoblanadi (narx shunday). */
  private usageOf(meta: GeminiUsageMetadata | undefined): LlmUsage | null {
    if (!meta) return null;
    return {
      inputTokens: meta.promptTokenCount ?? 0,
      outputTokens:
        (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0),
      cachedInputTokens: meta.cachedContentTokenCount ?? 0,
    };
  }

  private isTimeout(err: unknown): boolean {
    return (
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError')
    );
  }

  /** Sifat uchun: to‘liq flash > flash-lite > pro. Embedding/rasm/tts chetlanadi. */
  private modelPreferScore(name: string): number {
    const n = name.toLowerCase();
    if (n.includes('embedding') || n.includes('image') || n.includes('tts')) {
      return 0;
    }
    if (n.includes('flash-lite') || n.includes('flash_lite')) return 85;
    if (n.includes('flash')) return 100;
    if (n.includes('pro')) return 30;
    return 10;
  }

  private normalizeModel(name: string): string {
    return name
      .trim()
      .replace(/^models\//i, '')
      .replace(/^model\//i, '');
  }

  private shortMsg(msg: string): string {
    return msg.replace(/\s+/g, ' ').slice(0, 100);
  }
}

/**
 * Gemini yaroqsiz kalitga 401 emas, 400 «API key not valid» qaytaradi —
 * shuning uchun sabab urinishlar matnidan (kodda, bir joyda) aniqlanadi.
 */
function geminiFailureReason(errors: string[]): LlmFailureReason {
  if (errors.some((e) => /API key|API_KEY_INVALID|: 40[13] /.test(e))) {
    return 'auth';
  }
  if (errors.some((e) => e.includes(': 429 '))) return 'quota';
  if (errors.some((e) => e.includes(': 404 '))) return 'model';
  return 'other';
}

/** Xom PCM (mono, 16-bit) → WAV: brauzer `new Audio()` PCM ni olmaysiz. */
function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const dataSize = pcm.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt bloki o'lchami
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate (16-bit)
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bit per sample
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcm]);
}
