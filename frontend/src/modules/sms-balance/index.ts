import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * Korxona SMS balansi (reklama SMS'i uchun). To'ldirish — Cleanet'ga to'lov
 * (platformaning Click hisobi), korxona kassasiga yozilmaydi.
 */
/** `spent`/`held` — server bitta yuborishni bitta qatorga yig'adi (`ledgerRows`). */
export type SmsBalanceKind = 'topup' | 'reserve' | 'settle' | 'release' | 'adjust' | 'gift' | 'spent' | 'held' | 'service';

export type SmsBalanceRow = {
  id: string;
  kind: SmsBalanceKind;
  amount: number;
  note: string | null;
  at: string;
  /** `spent` / `held` — SMS xabarnoma id'si (hisobotiga havola). */
  campaignId?: string;
  /** `service` — bir oydagi buyurtma SMS'lari: `YYYY-MM` va soni. */
  month?: string;
  count?: number;
};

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
  history: SmsBalanceRow[];
  /** Eskiroq harakatlar ham bor, ro'yxatda yo'q (eski serverda yo'q). */
  historyTruncated?: boolean;
  /** Balans shundan kam — «kam qoldi» (server ogohlantirishi bilan bir qiymat). */
  lowThreshold?: number;
  /** `at_cost` — xizmat SMS'lari ham shu balansdan, tannarxda. Eski serverda yo'q. */
  billing?: 'included' | 'at_cost';
  /** Shu oy xizmat SMS'lariga yechilgan (soni va sof summa). */
  serviceThisMonth?: { count: number; spent: number };
  /** Shu oy boshlangan xabarnomalar: hisoblangan narx va hali ushlab turilgani (eski serverda yo'q). */
  promoThisMonth?: { spent: number; held: number };
  /** Cleanet bergan sovg'a jami (balansga qo'shilgan; eski serverda yo'q). */
  gift?: number;
  /** Click Prepare qilgan, tasdiq kelmagan to'ldirishlar (eski serverda yo'q). */
  unconfirmed?: { id: string; amount: number; clickTransId: string | null; at: string }[];
};

export const SMS_BALANCE_KINDS: readonly SmsBalanceKind[] = ['topup', 'reserve', 'settle', 'release', 'adjust', 'gift'];

const key = (companyId?: string) => ['sms-balance', companyId ?? 'mine'] as const;

export const smsBalanceApi = {
  mine: () => api.get<SmsBalanceOverview>('/sms-balance').then((r) => r.data),
  topup: (amount: number, back: SmsTopupBack) =>
    api
      .post<{ topupId: string; amount: number; paymentUrl: string }>('/sms-balance/topup', { amount, back })
      .then((r) => r.data),
  ofCompany: (companyId: string) =>
    api.get<SmsBalanceOverview>(`/platform/sms-balance/${companyId}`).then((r) => r.data),
  adjust: (companyId: string, amount: number, note: string) =>
    api.post<SmsBalanceOverview>(`/platform/sms-balance/${companyId}/adjust`, { amount, note }).then((r) => r.data),
};

export function useSmsBalance(enabled = true) {
  return useQuery({ queryKey: key(), queryFn: smsBalanceApi.mine, enabled });
}

/** Click'dan keyin qaytiladigan sahifa (server ro'yxati — `SMS_TOPUP_BACK_PATH`). */
/** Click'dan qaytiladigan «SMS» tabi (server ro'yxati yopiq). */
export type SmsTopupBack = 'account' | 'promo' | 'auto';

/**
 * To'ldirish qaysi sahifada boshlandi — rahbar Click'dan o'sha yerga qaytadi
 * (egasi 2026-12-06). Tugma bir nechta sahifada bir xil komponent, shuning
 * uchun prop emas, manzildan.
 */
export function topupBackHere(): SmsTopupBack {
  // Modullar mobil bilan umumiy — u yerda `window.location` yo'q.
  if (typeof window === 'undefined' || !window.location) return 'account';
  if (window.location.pathname.startsWith('/promo-sms')) return 'promo';
  if (window.location.pathname.startsWith('/sms/auto')) return 'auto';
  return 'account';
}

export function useSmsTopup() {
  return useMutation({
    mutationFn: (amount: number) => smsBalanceApi.topup(amount, topupBackHere()),
    onError: appToast.fromError,
  });
}

/**
 * Click'dan qaytish (`?smsPaid=1`) — bir marta o'qiladi va URL'dan darhol
 * o'chiriladi (yangilashda xabar takrorlanmasin).
 */
export function useSmsPaidReturn(): boolean {
  const qc = useQueryClient();
  const [on] = useState(
    () => typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).get('smsPaid') === '1',
  );
  useEffect(() => {
    if (!on) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('smsPaid');
    window.history.replaceState(window.history.state, '', url.toString());
    // Click tasdig'i (Complete) odatda qaytishdan oldin keladi, lekin
    // kechikishi mumkin — balans (va xabarnoma hisobi) bir necha marta
    // yangilanadi, rahbar sahifani qayta ochmasin. Rejected: bitta 5 soniyalik
    // yangilash — tasdiq kechiksa balans eski qolardi.
    const timers = [3000, 8000, 15000, 30000].map((ms) =>
      window.setTimeout(() => {
        void qc.invalidateQueries({ queryKey: ['sms-balance'] });
        void qc.invalidateQueries({ queryKey: ['promo-sms'] });
      }, ms),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [on, qc]);
  return on;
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
