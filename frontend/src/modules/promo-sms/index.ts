import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * SMS xabarnoma — reklama SMS tarqatmasi (e'lonlardan alohida). Faqat
 * aksiya SMS'iga rozi mijozlarga, korxona SMS balansidan.
 */
export const PROMO_AUDIENCE_KINDS = ['all', 'customers', 'prospects', 'inactive', 'regular', 'lapsed'] as const;
export type PromoAudienceKind = (typeof PROMO_AUDIENCE_KINDS)[number];
export type PromoAudience = { kind: PromoAudienceKind; days?: number };
/** Tez tanlov — «oxirgi buyurtmasidan N kun» (server 7–730 ga qisadi). */
export const PROMO_INACTIVE_DAYS = [30, 60, 90, 180, 365] as const;
export const PROMO_INACTIVE_DAYS_DEFAULT = 60;

export type PromoSmsStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled';
export type PromoSmsModeration = 'moderation' | 'approved' | 'rejected';

export type PromoSmsSendError =
  | 'by_owner'
  | 'not_approved'
  | 'text_changed'
  | 'sms_off'
  | 'no_recipients'
  | 'eskiz_low'
  | 'balance';

/** Matn — bir marta moderatsiyadan o'tadi, qayta-qayta ishlatiladi. */
export type PromoSmsTemplate = {
  id: string;
  text: string;
  /** Yuboriladigan to'liq matn («<SMS nomi>: <matn>»). */
  full: string | null;
  parts: number;
  /** `null` — hali yuborilmagan (yoki SMS nomi o'zgarib eskirgan — `stale`). */
  moderation: PromoSmsModeration | null;
  stale: boolean;
  /** Eskiz kabinetidan o'chirilgan — qayta yuborish yoki o'chirish kerak (eski serverda yo'q). */
  missing?: boolean;
  submittedAt: string | null;
  createdAt: string;
  /** Nechta tarqatmada ishlatilgan. */
  used: number;
};

export type PromoSmsCampaign = {
  id: string;
  templateId: string | null;
  text: string;
  full: string | null;
  audience: PromoAudience;
  status: PromoSmsStatus;
  sendAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  total: number;
  reserved: number;
  /** Haqiqiy narx (ustama bilan) — yakundan keyin. */
  cost: number | null;
  settledAt: string | null;
  error: PromoSmsSendError | string | null;
  createdAt: string;
  createdByName?: string | null;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
};

export type PromoSmsOverview = {
  available: boolean;
  off: 'platform' | 'not_allowed' | 'company' | null;
  balance: number;
  consented: number;
  submitAllowed: boolean;
  textMax: number;
  partPrice: number;
  markupPct: number;
};

export type PromoSmsCampaignInput = { templateId: string; audience: PromoAudience; sendAt: string | null };

const keys = {
  all: ['promo-sms'] as const,
  overview: ['promo-sms', 'overview'] as const,
  templates: ['promo-sms', 'templates'] as const,
  campaigns: ['promo-sms', 'campaigns'] as const,
  campaign: (id: string) => ['promo-sms', 'campaign', id] as const,
  audience: (a: PromoAudience, parts: number) => ['promo-sms', 'audience', a.kind, a.days ?? null, parts] as const,
};

export const promoSmsApi = {
  overview: () => api.get<PromoSmsOverview>('/promo-sms/overview').then((r) => r.data),
  templates: () => api.get<PromoSmsTemplate[]>('/promo-sms/templates').then((r) => r.data),
  createTemplate: (text: string) => api.post<PromoSmsTemplate>('/promo-sms/templates', { text }).then((r) => r.data),
  updateTemplate: (id: string, text: string) =>
    api.patch<PromoSmsTemplate>(`/promo-sms/templates/${id}`, { text }).then((r) => r.data),
  resubmitTemplate: (id: string) => api.post<PromoSmsTemplate>(`/promo-sms/templates/${id}/submit`).then((r) => r.data),
  removeTemplate: (id: string) => api.delete(`/promo-sms/templates/${id}`).then((r) => r.data),
  campaigns: () => api.get<PromoSmsCampaign[]>('/promo-sms').then((r) => r.data),
  campaign: (id: string) => api.get<PromoSmsCampaign>(`/promo-sms/${id}`).then((r) => r.data),
  createCampaign: (input: PromoSmsCampaignInput) => api.post<PromoSmsCampaign>('/promo-sms', input).then((r) => r.data),
  cancelCampaign: (id: string) => api.post<PromoSmsCampaign>(`/promo-sms/${id}/cancel`).then((r) => r.data),
  audience: (a: PromoAudience, parts: number) =>
    api
      .get<{ recipients: number; estimate: number }>('/promo-sms/audience', {
        params: { kind: a.kind, days: a.days, parts },
      })
      .then((r) => r.data),
};

export function usePromoSmsOverview() {
  return useQuery({ queryKey: keys.overview, queryFn: promoSmsApi.overview });
}

export function usePromoSmsTemplates() {
  return useQuery({ queryKey: keys.templates, queryFn: promoSmsApi.templates });
}

export function usePromoSmsCampaigns() {
  return useQuery({
    queryKey: keys.campaigns,
    queryFn: promoSmsApi.campaigns,
    refetchInterval: (q) => (q.state.data?.some((c) => c.status === 'sending') ? 10_000 : false),
  });
}

export function usePromoSmsCampaign(id: string | undefined) {
  return useQuery({
    queryKey: keys.campaign(id ?? ''),
    queryFn: () => promoSmsApi.campaign(id!),
    enabled: !!id,
    // Ketayotgan yuborish jarayoni ko'rinsin.
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      return st === 'sending' || st === 'scheduled' ? 10_000 : false;
    },
  });
}

/** Tanlov o'zgarganda — nechta kishi va qancha turadi. */
export function usePromoAudiencePreview(a: PromoAudience, parts: number, enabled = true) {
  return useQuery({
    queryKey: keys.audience(a, parts),
    queryFn: () => promoSmsApi.audience(a, parts),
    enabled,
    placeholderData: keepPreviousData,
  });
}

function useInvalidating<A, R>(fn: (arg: A) => Promise<R>, toast?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.all });
      if (toast) appToast.success(toast);
    },
    onError: appToast.fromError,
  });
}

export function useCreatePromoTemplate() {
  return useInvalidating((text: string) => promoSmsApi.createTemplate(text), 'smsCampaigns.templates.created');
}

export function useUpdatePromoTemplate() {
  return useInvalidating(
    ({ id, text }: { id: string; text: string }) => promoSmsApi.updateTemplate(id, text),
    'smsCampaigns.templates.created',
  );
}

export function useResubmitPromoTemplate() {
  return useInvalidating((id: string) => promoSmsApi.resubmitTemplate(id), 'smsCampaigns.templates.created');
}

export function useRemovePromoTemplate() {
  return useInvalidating((id: string) => promoSmsApi.removeTemplate(id));
}

export function useCreatePromoCampaign() {
  return useInvalidating((input: PromoSmsCampaignInput) => promoSmsApi.createCampaign(input), 'smsCampaigns.send.scheduledToast');
}

export function useCancelPromoCampaign() {
  return useInvalidating((id: string) => promoSmsApi.cancelCampaign(id));
}
