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

export type PromoSmsStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled';
export type PromoSmsModeration = 'moderation' | 'approved' | 'rejected';

export type PromoSmsSendError =
  | 'by_owner'
  | 'not_approved'
  | 'text_changed'
  | 'sms_off'
  | 'no_recipients'
  | 'eskiz_low'
  | 'balance';

export type PromoSmsProgress = {
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
};

export type PromoSmsSend = PromoSmsProgress & {
  status: PromoSmsStatus;
  sendAt: string | null;
  total: number;
  reserved: number;
  /** Eskiz haqiqiy narxi (ustama bilan) — yakundan keyin. */
  cost: number | null;
  error: PromoSmsSendError | string | null;
};

export type PromoSmsView = {
  id: string;
  available: boolean;
  off: 'platform' | 'not_allowed' | 'company' | null;
  text: string;
  textMax: number;
  audience: PromoAudience;
  /** Moderatsiyaga va yuborishga ketadigan to'liq matn. */
  full: string | null;
  parts: number;
  problem: 'empty' | 'too_long' | null;
  moderation: PromoSmsModeration | null;
  /** SMS nomi o'zgargani uchun tasdiqlangan matn eskirgan. */
  stale: boolean;
  submittedAt: string | null;
  recipients: number;
  estimate: number;
  balance: number;
  enough: boolean;
  submitAllowed: boolean;
  createdAt: string;
  send: PromoSmsSend;
};

export type PromoSmsListItem = PromoSmsProgress & {
  id: string;
  text: string;
  audience: PromoAudience;
  status: PromoSmsStatus;
  moderation: PromoSmsModeration | null;
  sendAt: string | null;
  finishedAt: string | null;
  total: number;
  reserved: number;
  cost: number | null;
  error: string | null;
  createdAt: string;
};

export type PromoSmsOverview = {
  available: boolean;
  off: 'platform' | 'not_allowed' | 'company' | null;
  balance: number;
  consented: number;
};

export type PromoSmsInput = { text?: string; audience?: PromoAudience };

/** Ro'yxatdagi holat so'zi: qoralamada — moderatsiya holati, keyin — yuborish holati. */
export function promoSmsStatusKey(c: { status: PromoSmsStatus; moderation: PromoSmsModeration | null }) {
  if (c.status === 'draft') return c.moderation ?? 'draft';
  return c.status;
}

/** Tahrir mumkinmi — rejalashtirilgan va yuborilgan o'zgarmaydi (server ham shunday). */
export function promoSmsLocked(status: PromoSmsStatus): boolean {
  return status === 'scheduled' || status === 'sending' || status === 'sent';
}

const keys = {
  all: ['promo-sms'] as const,
  list: ['promo-sms', 'list'] as const,
  overview: ['promo-sms', 'overview'] as const,
  one: (id: string) => ['promo-sms', 'one', id] as const,
  audience: (a: PromoAudience, parts: number) => ['promo-sms', 'audience', a.kind, a.days ?? null, parts] as const,
};

export const promoSmsApi = {
  overview: () => api.get<PromoSmsOverview>('/promo-sms/overview').then((r) => r.data),
  list: () => api.get<PromoSmsListItem[]>('/promo-sms').then((r) => r.data),
  get: (id: string) => api.get<PromoSmsView>(`/promo-sms/${id}`).then((r) => r.data),
  create: (input: PromoSmsInput) => api.post<PromoSmsView>('/promo-sms', input).then((r) => r.data),
  update: (id: string, input: PromoSmsInput) => api.patch<PromoSmsView>(`/promo-sms/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/promo-sms/${id}`).then((r) => r.data),
  submit: (id: string) => api.post<PromoSmsView>(`/promo-sms/${id}/submit`).then((r) => r.data),
  schedule: (id: string, sendAt: string | null) =>
    api.post<PromoSmsView>(`/promo-sms/${id}/schedule`, { sendAt }).then((r) => r.data),
  cancel: (id: string) => api.post<PromoSmsView>(`/promo-sms/${id}/cancel`).then((r) => r.data),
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

export function usePromoSmsList() {
  return useQuery({
    queryKey: keys.list,
    queryFn: promoSmsApi.list,
    refetchInterval: (q) => (q.state.data?.some((c) => c.status === 'sending') ? 10_000 : false),
  });
}

export function usePromoSms(id: string | undefined) {
  return useQuery({
    queryKey: keys.one(id ?? ''),
    queryFn: () => promoSmsApi.get(id!),
    enabled: !!id,
    // Ketayotgan yuborish jarayoni ko'rinsin.
    refetchInterval: (q) => {
      const st = q.state.data?.send.status;
      return st === 'sending' || st === 'scheduled' ? 10_000 : false;
    },
  });
}

/** Tanlov o'zgarganda — nechta kishi va qancha turadi. */
export function usePromoAudiencePreview(a: PromoAudience, parts: number, enabled: boolean) {
  return useQuery({
    queryKey: keys.audience(a, parts),
    queryFn: () => promoSmsApi.audience(a, parts),
    enabled,
    placeholderData: keepPreviousData,
  });
}

function useCampaignMutation<A>(fn: (arg: A) => Promise<PromoSmsView>, toast?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      qc.setQueryData(keys.one(data.id), data);
      void qc.invalidateQueries({ queryKey: keys.list });
      if (toast) appToast.success(toast);
    },
    onError: appToast.fromError,
  });
}

export function useCreatePromoSms() {
  return useCampaignMutation((input: PromoSmsInput) => promoSmsApi.create(input));
}

export function useUpdatePromoSms(id: string) {
  return useCampaignMutation((input: PromoSmsInput) => promoSmsApi.update(id, input), 'smsCampaigns.saved');
}

export function useSubmitPromoSms(id: string) {
  return useCampaignMutation(() => promoSmsApi.submit(id), 'smsCampaigns.submitted');
}

export function useSchedulePromoSms(id: string) {
  return useCampaignMutation((sendAt: string | null) => promoSmsApi.schedule(id, sendAt), 'smsCampaigns.send.scheduledToast');
}

export function useCancelPromoSms(id: string) {
  return useCampaignMutation(() => promoSmsApi.cancel(id));
}

export function useRemovePromoSms() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => promoSmsApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
    onError: appToast.fromError,
  });
}
