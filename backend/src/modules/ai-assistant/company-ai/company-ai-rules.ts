import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_DEEPINFRA_MODEL,
  LLM_PROVIDERS,
  type LlmConfig,
  type LlmProvider,
} from '../llm/llm.types';
import { ownEngine } from '../llm/ai-tasks';
import type { LlmFailureReason } from '../llm/llm-errors';

/** Kalit qayerdan olinadi — tanlov; kalitning o‘zi alohida saqlanadi. */
export const AI_KEY_SOURCES = ['platform', 'own'] as const;
export type AiKeySource = (typeof AI_KEY_SOURCES)[number];

export const DEFAULT_COMPANY_GEMINI_MODEL = 'gemini-3.6-flash';

export type CompanyAiKeyFields = {
  aiKeySource: string | null | undefined;
  aiLlmProvider: string | null | undefined;
  /** Ochilgan (decrypt) kalit — yo‘q bo‘lsa null. */
  geminiApiKey: string | null;
  geminiModel: string | null | undefined;
  anthropicApiKey: string | null;
  anthropicModel: string | null | undefined;
  deepinfraApiKey: string | null;
  deepinfraModel: string | null | undefined;
  azureSpeechApiKey: string | null;
  azureSpeechRegion: string | null | undefined;
};

export function normalizeAiKeySource(
  value: string | null | undefined,
): AiKeySource {
  return value === 'own' ? 'own' : 'platform';
}

export function normalizeCompanyLlmProvider(
  value: string | null | undefined,
): LlmProvider {
  return (LLM_PROVIDERS as readonly string[]).includes(value ?? '')
    ? (value as LlmProvider)
    : 'gemini';
}

/** O‘z kaliti tanlanganda tanlangan provayderning kaliti bor-yo‘qligi. */
export function companyOwnKeyReady(fields: CompanyAiKeyFields): boolean {
  const provider = normalizeCompanyLlmProvider(fields.aiLlmProvider);
  if (provider === 'anthropic') {
    return Boolean(fields.anthropicApiKey?.trim());
  }
  if (provider === 'deepinfra') {
    return Boolean(fields.deepinfraApiKey?.trim());
  }
  return Boolean(fields.geminiApiKey?.trim());
}

/**
 * Korxona o‘z kalitidan LlmConfig. Kalit yetishmasa `null` —
 * chaqiruvchi aniq xabar beradi (platformaga jim o‘tmaydi).
 */
export function buildOwnLlmConfig(
  fields: CompanyAiKeyFields,
): LlmConfig | null {
  if (normalizeAiKeySource(fields.aiKeySource) !== 'own') return null;
  if (!companyOwnKeyReady(fields)) return null;

  const provider = normalizeCompanyLlmProvider(fields.aiLlmProvider);
  const keys = {
    gemini: fields.geminiApiKey?.trim() || null,
    anthropic: fields.anthropicApiKey?.trim() || null,
    deepinfra: fields.deepinfraApiKey?.trim() || null,
    azure: fields.azureSpeechApiKey?.trim() || null,
  };
  const models = {
    gemini: fields.geminiModel?.trim() || DEFAULT_COMPANY_GEMINI_MODEL,
    anthropic: fields.anthropicModel?.trim() || DEFAULT_ANTHROPIC_MODEL,
    deepinfra: fields.deepinfraModel?.trim() || DEFAULT_DEEPINFRA_MODEL,
  };
  const regions = {
    azure: fields.azureSpeechRegion?.trim() || null,
  };
  // Qidiruv / STT / TTS — korxonaning O'Z kalitlaridan (suhbat
  // provayderi qila olsa o'sha, aks holda Gemini / Azure / DeepInfra).
  return {
    provider,
    apiKey: keys[provider]!,
    model: models[provider],
    embed: ownEngine('embed', provider, keys, models, regions),
    speech: ownEngine('speech', provider, keys, models, regions),
    tts: ownEngine('tts', provider, keys, models, regions),
    talk: keys.gemini ? { apiKey: keys.gemini } : null,
    keySource: 'own',
  };
}

/** O‘z kaliti ishlatilganda oylik $ chegarasi o‘chiriladi (pul korxonanikiga ketadi). */
export function limitsForKeySource<T extends { monthlyCompanyUsd: number }>(
  limits: T,
  keySource: 'platform' | 'own' | undefined,
): T {
  if (keySource !== 'own') return limits;
  return { ...limits, monthlyCompanyUsd: 0 };
}

/**
 * Bir kishiga kunlik Cleanet maksimumi (0 — cheklanmagan).
 *
 * O'z kalitida Cleanet maksimumi ham, korxonaga alohida qo'yilgani ham
 * ISHLAMAYDI: pulni korxona provayderga o'zi to'laydi, kim qancha so'rashini
 * rahbar lavozim chegaralari bilan o'zi belgilaydi. Cleanet kalitida —
 * korxonaga alohida → platforma.
 */
export function personCeilingFor(
  control: { ownKey: boolean; dailyUser: number | null },
  platformDaily: number,
): number {
  if (control.ownKey) return 0;
  return control.dailyUser ?? platformDaily;
}

/** O'z kaliti ishlamaganda xodim/rahbar ko'radigan matn (sabab bo'yicha). */
const OWN_KEY_OWNER_TEXT: Record<LlmFailureReason, string> = {
  auth: 'O‘z AI kalitingizni provayder rad etdi — kalit noto‘g‘ri yoki o‘chirilgan. Yangi kalitni «Sozlamalar → AI yordamchi» da kiriting.',
  quota:
    'O‘z AI kalitingizning limiti tugadi — provayder hisobida kvota yoki to‘lov tugagan. Hisobni to‘ldiring yoki Cleanet kalitiga o‘ting.',
  model:
    'O‘z AI kalitingizdagi model topilmadi. Model nomini «Sozlamalar → AI yordamchi» da tuzating.',
  other:
    'O‘z AI kalitingizning provayderi javob bermadi. Birozdan keyin qayta urinib ko‘ring.',
};

/**
 * O'z kaliti provayderda yiqildi: xodim kalitni tuzata olmaydi — unga
 * umumiy jumla («rahbarga ayting»), texnik tafsilot va Google/Billing
 * maslahati EMAS; rahbarga — aniq sabab va qayerda tuzatiladi.
 * Rahbarga bildirishnoma faqat haqiqiy sozlama muammosida (`other` —
 * vaqtincha tarmoq xatosi, xabar shovqin bo'lardi).
 */
export function ownKeyFailure(
  reason: LlmFailureReason,
  isOwner: boolean,
): { message: string; notify: boolean } {
  return {
    message: isOwner
      ? OWN_KEY_OWNER_TEXT[reason]
      : reason === 'other'
        ? 'AI yordamchi hozir javob bermadi. Birozdan keyin qayta urinib ko‘ring.'
        : 'AI yordamchi hozir ishlamayapti: korxonaning AI kalitida muammo bor. Rahbaringizga ayting.',
    notify: reason !== 'other',
  };
}
