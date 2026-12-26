import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * Korxona imkoniyatlari va tariflar. Qaror SERVERDA (`resolveEntitlements`,
 * `CompanyFeaturesService`) — bu yerda faqat ko'rsatish. Katalog tartibi
 * serverdagi `COMPANY_FEATURES` bilan bir xil (guruhlash uchun).
 */
export const COMPANY_FEATURES = [
  'ai_assistant',
  'customer_bot',
  'bot_ordering',
  'customer_bot_ai',
  'kabinet',
  'instagram',
  'instagram_ai',
  'customer_sms',
  'promo_sms',
  'face_login',
  'attendance',
  'telephony',
  'click_online',
] as const;
export type CompanyFeature = (typeof COMPANY_FEATURES)[number];

/**
 * Funksiya boshqasisiz ishlamaydi — serverdagi `FEATURE_REQUIRES` nusxasi
 * (server baribir rad etadi). `all` — hammasi, `any` — bittasi yetadi.
 */
type FeatureRequirement = { all?: CompanyFeature[]; any?: CompanyFeature[] };
export const FEATURE_REQUIRES: Partial<Record<CompanyFeature, FeatureRequirement>> = {
  bot_ordering: { any: ['customer_bot', 'kabinet'] },
  customer_bot_ai: { all: ['customer_bot'] },
  kabinet: { any: ['customer_bot', 'customer_sms'] },
  instagram_ai: { all: ['instagram'] },
  promo_sms: { all: ['customer_sms'] },
};

/** Bot bilan birga keladi — serverdagi `FEATURE_INCLUDES` nusxasi. */
export const FEATURE_INCLUDES: Partial<Record<CompanyFeature, CompanyFeature[]>> = {
  customer_bot: ['kabinet'],
};

/** Qaysi yoqilgan funksiya bilan birga keladi (alohida o'chirilmaydi). */
export function includedBy(on: CompanyFeature[], f: CompanyFeature): CompanyFeature | null {
  return on.find((x) => FEATURE_INCLUDES[x]?.includes(f)) ?? null;
}

const unmetIn = (on: Set<CompanyFeature>, f: CompanyFeature) => {
  const req = FEATURE_REQUIRES[f];
  if (!on.has(f) || !req) return false;
  if (req.all?.some((x) => !on.has(x))) return true;
  return Boolean(req.any && !req.any.some((x) => on.has(x)));
};

/** Yoqilgan, lekin kerakli funksiyasi yo'q funksiyalar. */
export function unmetFeatures(features: CompanyFeature[]): CompanyFeature[] {
  const on = new Set(features);
  return COMPANY_FEATURES.filter((f) => unmetIn(on, f));
}

/**
 * Tumbler bosilganda: yoqilsa — `all` dagi keraklilar ham yoqiladi (`any` da
 * tanlash egasiniki — ogohlantirish chiqadi); o'chirilsa — endi ishlay olmaydigan
 * bog'liqlari ham o'chadi (zanjir bo'yicha).
 */
export function toggleFeatures(
  current: CompanyFeature[],
  list: CompanyFeature[],
  on: boolean,
): CompanyFeature[] {
  const set = new Set(current);
  if (on) {
    for (const f of list) {
      set.add(f);
      for (const x of FEATURE_REQUIRES[f]?.all ?? []) set.add(x);
    }
  } else {
    for (const f of list) set.delete(f);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of [...set]) {
        if (unmetIn(set, f)) {
          set.delete(f);
          changed = true;
        }
      }
    }
  }
  for (const f of [...set]) for (const x of FEATURE_INCLUDES[f] ?? []) set.add(x);
  return COMPANY_FEATURES.filter((f) => set.has(f));
}

/**
 * Serverdagi `brokenByOverride` nusxasi: korxona qo'shimchasi o'zgarsa YANGI
 * buziladigan funksiyalar (avvaldan buzuqlari hisobga olinmaydi). `entitled` —
 * tarif + qo'shimcha bo'yicha ochiqlar; `inPlan` — «tarifdagidek»da yoqiladimi.
 */
export function overrideBreaks(
  entitled: CompanyFeature[],
  feature: CompanyFeature,
  mode: 'grant' | 'revoke' | 'default',
  inPlan: boolean,
): CompanyFeature[] {
  const next = new Set(entitled);
  if (mode === 'grant' || (mode === 'default' && inPlan)) next.add(feature);
  else next.delete(feature);
  const before = new Set(unmetFeatures(entitled));
  return unmetFeatures(COMPANY_FEATURES.filter((f) => next.has(f))).filter((f) => !before.has(f));
}

export type EntitlementReason =
  | 'plan'
  | 'platform_off'
  | 'not_allowed'
  | 'subscription'
  | 'not_configured'
  | 'owner_off';
export type FeatureSource = 'plan' | 'grant' | 'revoke' | 'none';

export interface FeatureEntitlement {
  active: boolean;
  reason: EntitlementReason | null;
  allowed: boolean;
  source: FeatureSource;
}

export interface CompanyEntitlements {
  plan: string;
  features: Record<CompanyFeature, FeatureEntitlement>;
}

export interface CompanyPlan {
  code: string;
  name: string;
  monthlyPrice: number | null;
  features: CompanyFeature[];
  /** Tarif chegaralari: `null` — platforma qiymati, 0 — cheklanmagan. */
  aiMonthlyUsd: number | null;
  aiDailyUserLimit: number | null;
  smsMonthlyLimit: number | null;
  sortOrder: number;
  /** Yangi korxonalar shu tarifga tushadi; o'chirilmaydi. */
  isDefault: boolean;
  companies: number;
}

/** Ekrandagi guruhlar (maket bo'yicha). */
export const FEATURE_GROUPS: { key: string; features: CompanyFeature[] }[] = [
  { key: 'channels', features: ['customer_bot', 'bot_ordering', 'kabinet', 'instagram'] },
  { key: 'ai', features: ['ai_assistant', 'customer_bot_ai', 'instagram_ai'] },
  { key: 'sms', features: ['customer_sms', 'promo_sms'] },
  { key: 'staff', features: ['face_login', 'attendance'] },
  { key: 'own', features: ['telephony', 'click_online'] },
];

const keys = {
  mine: ['entitlements', 'me'] as const,
  company: (id: string) => ['entitlements', 'company', id] as const,
  plans: ['entitlements', 'plans'] as const,
};

export function useCompanyEntitlements(id: string) {
  return useQuery({
    queryKey: keys.company(id),
    queryFn: () =>
      api.get<CompanyEntitlements>(`/entitlements/companies/${id}`).then((r) => r.data),
    enabled: Boolean(id),
  });
}

/** Rahbar: o'z korxonasining imkoniyatlari (sozlama tablaridagi yozuv uchun). */
export function useMyEntitlements(enabled = true) {
  return useQuery({
    queryKey: keys.mine,
    queryFn: () => api.get<CompanyEntitlements>('/entitlements/me').then((r) => r.data),
    enabled,
    staleTime: 60_000,
  });
}

/** Tarifda yo'q funksiyalar (sabab `plan`) — boshqa sabablar o'z tabida aytiladi. */
export function notInPlan(
  data: CompanyEntitlements | undefined,
  features: readonly CompanyFeature[],
): CompanyFeature[] {
  if (!data) return [];
  return features.filter((f) => data.features[f]?.reason === 'plan');
}

export function usePlans(enabled = true) {
  return useQuery({
    queryKey: keys.plans,
    queryFn: () => api.get<CompanyPlan[]>('/entitlements/plans').then((r) => r.data),
    enabled,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['entitlements'] });
    void qc.invalidateQueries({ queryKey: ['companies'] });
    void qc.invalidateQueries({ queryKey: ['subscription'] });
  };
}

export function useSetCompanyPlan(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (data: { planCode: string; monthlyFee?: number | null }) =>
      api.patch(`/entitlements/companies/${id}/plan`, data).then((r) => r.data),
    onSuccess: () => {
      invalidate();
      appToast.success('entitlements.toast.planChanged');
    },
    onError: appToast.fromError,
  });
}

export function useSetOverride(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (data: { feature: CompanyFeature; mode: 'grant' | 'revoke' | 'default' }) =>
      api.patch(`/entitlements/companies/${id}/overrides`, data).then((r) => r.data),
    onSuccess: () => {
      invalidate();
      appToast.success('entitlements.toast.overrideSaved');
    },
    onError: appToast.fromError,
  });
}

export function useCreatePlan() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (data: {
      code: string;
      name: string;
      monthlyPrice: number | null;
      features: CompanyFeature[];
      isDefault?: boolean;
      aiMonthlyUsd?: number | null;
      aiDailyUserLimit?: number | null;
      smsMonthlyLimit?: number | null;
    }) => api.post<CompanyPlan>('/entitlements/plans', data).then((r) => r.data),
    onSuccess: () => {
      invalidate();
      appToast.success('entitlements.toast.planCreated');
    },
    onError: appToast.fromError,
  });
}

export function useUpdatePlan() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      code,
      ...data
    }: {
      code: string;
      name?: string;
      monthlyPrice?: number | null;
      features?: CompanyFeature[];
      isDefault?: boolean;
      aiMonthlyUsd?: number | null;
      aiDailyUserLimit?: number | null;
      smsMonthlyLimit?: number | null;
    }) => api.patch(`/entitlements/plans/${code}`, data).then((r) => r.data),
    onSuccess: () => {
      invalidate();
      appToast.success('entitlements.toast.planSaved');
    },
    onError: appToast.fromError,
  });
}

export function useDeletePlan() {
  const invalidate = useInvalidate();
  return useMutation({
    // Korxonasi bor tarif — `moveTo` tarifga o'tkazilib o'chadi.
    mutationFn: ({ code, moveTo }: { code: string; moveTo?: string }) =>
      api.delete(`/entitlements/plans/${code}`, { params: moveTo ? { moveTo } : undefined }),
    onSuccess: () => {
      invalidate();
      appToast.success('entitlements.toast.planDeleted');
    },
    onError: appToast.fromError,
  });
}
