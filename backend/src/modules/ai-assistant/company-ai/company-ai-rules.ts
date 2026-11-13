import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_DEEPINFRA_MODEL,
  LLM_PROVIDERS,
  type LlmConfig,
  type LlmProvider,
} from '../llm/llm.types';
import { ownEngine } from '../llm/ai-tasks';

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
  };
  const models = {
    gemini: fields.geminiModel?.trim() || DEFAULT_COMPANY_GEMINI_MODEL,
    anthropic: fields.anthropicModel?.trim() || DEFAULT_ANTHROPIC_MODEL,
    deepinfra: fields.deepinfraModel?.trim() || DEFAULT_DEEPINFRA_MODEL,
  };
  // Qidiruv va ovoz — korxonaning O'Z kalitlaridan (suhbat provayderi
  // qila olsa o'sha, aks holda kiritilgan Gemini / DeepInfra kaliti).
  return {
    provider,
    apiKey: keys[provider]!,
    model: models[provider],
    embed: ownEngine('embed', provider, keys, models),
    speech: ownEngine('speech', provider, keys, models),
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
