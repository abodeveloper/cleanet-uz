import {
  COMPANY_FEATURES,
  FEATURE_INCLUDES,
  unmetRequirements,
  type CompanyFeature,
} from './features';

/**
 * Tarif + super admin qo'shimchasi → funksiya ochiqmi. SOF va YAGONA joy:
 * server eshiklari (`CompanyFeaturesService.has`) ham, super admin
 * ko'radigan holat (`resolveEntitlements`) ham shuni chaqiradi.
 */
export type EntitlementOverride = 'grant' | 'revoke';
export type EntitlementOverrides = Partial<
  Record<CompanyFeature, EntitlementOverride>
>;

/** Funksiya qayerdan: tarifda / qo'shimcha berilgan / olib qo'yilgan / tarifda yo'q. */
export type FeatureSource = 'plan' | 'grant' | 'revoke' | 'none';

export interface PlanAccess {
  code: string;
  features: readonly CompanyFeature[];
  overrides: EntitlementOverrides;
}

const KNOWN = new Set<string>(COMPANY_FEATURES);

export function isCompanyFeature(v: unknown): v is CompanyFeature {
  return typeof v === 'string' && KNOWN.has(v);
}

/**
 * Bazadagi ro'yxatdan faqat ma'lum kodlar, takrorsiz, katalog tartibida;
 * birga keladiganlari qo'shiladi (`FEATURE_INCLUDES`) — eski saqlangan tarif
 * ham migratsiyasiz yangi qoidada ishlaydi.
 */
export function sanitizePlanFeatures(stored: unknown): CompanyFeature[] {
  const set = new Set<unknown>(Array.isArray(stored) ? stored : []);
  for (const [f, list] of Object.entries(FEATURE_INCLUDES))
    if (set.has(f)) list.forEach((x) => set.add(x));
  return COMPANY_FEATURES.filter((f) => set.has(f));
}

export function sanitizeEntitlementOverrides(
  stored: unknown,
): EntitlementOverrides {
  const out: EntitlementOverrides = {};
  if (!stored || typeof stored !== 'object') return out;
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (isCompanyFeature(k) && (v === 'grant' || v === 'revoke')) out[k] = v;
  }
  return out;
}

export function featureSource(
  access: PlanAccess,
  feature: CompanyFeature,
): FeatureSource {
  const o = access.overrides[feature];
  if (o === 'revoke') return 'revoke';
  if (access.features.includes(feature)) return 'plan';
  if (o === 'grant') return 'grant';
  // Bot korxonaga alohida berilgan — birga keladigani ham o'sha yo'l bilan.
  for (const f of access.features.concat(
    Object.keys(access.overrides) as CompanyFeature[],
  ))
    if (FEATURE_INCLUDES[f]?.includes(feature) && hasFeature(access, f))
      return 'grant';
  return 'none';
}

export function hasFeature(
  access: PlanAccess,
  feature: CompanyFeature,
): boolean {
  const s = featureSource(access, feature);
  return s === 'plan' || s === 'grant';
}

/**
 * Qo'shimchani o'zgartirish. Tarifdagi holatga teng bo'lsa kalit olib
 * tashlanadi — ortiqcha «grant» tarif o'zgarganda kutilmagan natija bermasin.
 */
export function withOverride(
  access: PlanAccess,
  feature: CompanyFeature,
  mode: EntitlementOverride | 'default',
): EntitlementOverrides {
  const next = { ...access.overrides };
  const inPlan = access.features.includes(feature);
  if (
    mode === 'default' ||
    (mode === 'grant' && inPlan) ||
    (mode === 'revoke' && !inPlan)
  ) {
    delete next[feature];
  } else {
    next[feature] = mode;
  }
  return next;
}

/** Tarif + qo'shimcha bo'yicha ochiq funksiyalar (`hasFeature`). */
export function entitledFeatures(access: PlanAccess): CompanyFeature[] {
  return COMPANY_FEATURES.filter((f) => hasFeature(access, f));
}

/**
 * Qo'shimcha o'zgarsa kerakli funksiyasi yo'qolib qoladiganlar (`FEATURE_REQUIRES`).
 * Faqat YANGI buzilish: tekshiruvdan oldingi qo'shimchalar buzuq bo'lishi
 * mumkin — «hammasi toza bo'lsin» desak, ularni tuzatish ham to'silardi.
 * Tekshiruv faol holatga emas, tarif + qo'shimchaga: yoqish eshigidagi
 * funksiya olib qo'yilgandan keyin ham ishlab turadi (`SWITCH_GATED`).
 */
export function brokenByOverride(
  access: PlanAccess,
  next: EntitlementOverrides,
): CompanyFeature[] {
  const before = new Set(unmetRequirements(entitledFeatures(access)));
  return unmetRequirements(
    entitledFeatures({ ...access, overrides: next }),
  ).filter((f) => !before.has(f));
}

/** Tarif chegaralari; `null` — tarif qiymat bermagan (platformaniki ishlaydi). */
export interface PlanLimits {
  aiMonthlyUsd: number | null;
  aiDailyUserLimit: number | null;
  smsMonthlyLimit: number | null;
}

export const NO_PLAN_LIMITS: PlanLimits = {
  aiMonthlyUsd: null,
  aiDailyUserLimit: null,
  smsMonthlyLimit: null,
};

/** Chegara qayerdan: korxonaga alohida / tarifdan / platformadan. */
export type LimitSource = 'company' | 'plan' | 'platform';

/**
 * Korxona → tarif → platforma. YAGONA qoida: tekshiruv ham, ekran ham shu
 * javobni ishlatadi («maydonda 30, amalda 20» xatosi takrorlanmasin).
 * `value: null` — platforma qiymatini chaqiruvchi o'zi qo'yadi.
 */
export function inheritLimit(
  own: number | null | undefined,
  plan: number | null | undefined,
): { value: number | null; source: LimitSource } {
  if (own != null && Number.isFinite(own))
    return { value: Math.max(0, own), source: 'company' };
  if (plan != null && Number.isFinite(plan))
    return { value: Math.max(0, plan), source: 'plan' };
  return { value: null, source: 'platform' };
}
