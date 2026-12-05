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
