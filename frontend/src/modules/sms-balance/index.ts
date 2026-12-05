import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * Korxona SMS balansi (reklama SMS'i uchun). To'ldirish — Cleanet'ga to'lov
 * (platformaning Click hisobi), korxona kassasiga yozilmaydi.
 */
export type SmsBalanceKind = 'topup' | 'reserve' | 'settle' | 'release' | 'adjust' | 'gift';

export type SmsBalanceOverview = {
  balance: number;
  topupMin: number;
  /** Ustama, % — faqat super admin javobida (rahbarga ketmaydi). */
  markupPct?: number;
  ownMarkupPct?: number | null;
  /** Bir xizmat / aksiya SMS qismi, taxminan (yakuniy narx). Eski serverda yo'q. */
  serviceSmsPrice?: number;
  promoSmsPrice?: number;
  /** Onlayn to'ldirish ochiqmi (platforma yoqqan va Click sozlangan). */
  topupAvailable: boolean;
  history: { id: string; kind: SmsBalanceKind; amount: number; note: string | null; at: string }[];
  /** `at_cost` — xizmat SMS'lari ham shu balansdan, tannarxda. Eski serverda yo'q. */
  billing?: 'included' | 'at_cost';
  /** Shu oy xizmat SMS'lariga yechilgan (soni va sof summa). */
  serviceThisMonth?: { count: number; spent: number };
  /** Click Prepare qilgan, tasdiq kelmagan to'ldirishlar (eski serverda yo'q). */
  unconfirmed?: { id: string; amount: number; clickTransId: string | null; at: string }[];
};

export const SMS_BALANCE_KINDS: readonly SmsBalanceKind[] = ['topup', 'reserve', 'settle', 'release', 'adjust', 'gift'];

const key = (companyId?: string) => ['sms-balance', companyId ?? 'mine'] as const;

export const smsBalanceApi = {
  mine: () => api.get<SmsBalanceOverview>('/sms-balance').then((r) => r.data),
  topup: (amount: number) =>
    api.post<{ topupId: string; amount: number; paymentUrl: string }>('/sms-balance/topup', { amount }).then((r) => r.data),
  ofCompany: (companyId: string) =>
    api.get<SmsBalanceOverview>(`/platform/sms-balance/${companyId}`).then((r) => r.data),
  adjust: (companyId: string, amount: number, note: string) =>
    api.post<SmsBalanceOverview>(`/platform/sms-balance/${companyId}/adjust`, { amount, note }).then((r) => r.data),
};

export function useSmsBalance(enabled = true) {
  return useQuery({ queryKey: key(), queryFn: smsBalanceApi.mine, enabled });
}

export function useSmsTopup() {
  return useMutation({
    mutationFn: (amount: number) => smsBalanceApi.topup(amount),
    onError: appToast.fromError,
  });
}

export function useCompanySmsBalance(companyId: string) {
  return useQuery({ queryKey: key(companyId), queryFn: () => smsBalanceApi.ofCompany(companyId) });
}

export function useAdjustSmsBalance(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ amount, note }: { amount: number; note: string }) =>
      smsBalanceApi.adjust(companyId, amount, note),
    onSuccess: (data) => {
      qc.setQueryData(key(companyId), data);
      // Super admin SMS kartasi (tannarx rejimida balansni ko'rsatadi) ham yangilansin.
      void qc.invalidateQueries({ queryKey: ['platform', 'company-sms', companyId] });
      appToast.success('smsBalance.adjusted');
    },
    onError: appToast.fromError,
  });
}

/** `GET /platform/sms/eskiz-health` — Eskiz hisobi va korxonalar oldindan to'lagan pul jami. */
export type EskizHealth = {
  /** `null` — Eskiz javob bermadi yoki sozlanmagan. */
  eskiz: number | null;
  reserve: number;
  /** Balansi musbat korxonalar soni va balanslar jami. */
  prepaidCompanies: number;
  prepaidTotal: number;
  /** Tarifdagi tekin SMS'ning shu oy qolgani — Cleanet Eskiz'dan to'laydi (eski serverda yo'q). */
  freeLeftParts?: number;
  freeLeftCompanies?: number;
  freeLeftCost?: number;
  /** Yetishmayotgan summa; 0 — yetarli, `null` — Eskiz balansi noma'lum. */
  shortfall: number | null;
  companyLow: number;
};

/** `POST /platform/sms/price-check` — oxirgi SMS'ning Eskiz narxi (faqat narx maydonlari). */
export type SmsPriceCheck =
  | { found: false }
  | {
      found: true;
      sentAt: string;
      answered: boolean;
      status: unknown;
      price: unknown;
      totalPrice: unknown;
      parts: unknown;
      /** `parseSmsPrice` natijasi; `null` — tanilmadi yoki hali yakuniy emas. */
      recognized: number | null;
    };

export function useEskizHealth() {
  return useQuery({
    queryKey: ['platform', 'eskiz-health'],
    queryFn: () => api.get<EskizHealth>('/platform/sms/eskiz-health').then((r) => r.data),
  });
}

export function useSmsPriceCheck() {
  return useMutation({
    mutationFn: () => api.post<SmsPriceCheck>('/platform/sms/price-check').then((r) => r.data),
    onError: appToast.fromError,
  });
}
