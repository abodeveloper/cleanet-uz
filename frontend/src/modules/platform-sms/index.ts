import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/**
 * Super admin «SMS xizmati» — faqat o'qish (`PlatformSmsOverviewService`).
 * Raqamlar korxona rahbari «SMS → Hisob» da ko'radigani bilan bir qoida.
 */
export type PlatformSmsCompany = {
  id: string;
  name: string;
  archived: boolean;
  /** Buyurtma SMS'i ketmasligi sababi; `null` — ketyapti. */
  smsOff: 'platform' | 'not_allowed' | 'company' | null;
  billing: 'included' | 'at_cost';
  balance: number;
  toppedUp: number;
  gift: number;
  lastTopupAt: string | null;
  month: {
    parts: number;
    partsFromBalance: number;
    partsCleanet: number;
    partsFree: number;
    freeLimit: number;
    serviceSpent: number;
    promoSends: number;
    promoSpent: number;
    promoHeld: number;
    spent: number;
    notSent: number;
    noBalance: number;
    toppedUp: number;
    /** Cleanet daromadi (yechilgan − Eskiz tannarxi); `revenueApprox` — tannarx qisman ustamadan. */
    revenue: number;
    revenueApprox: boolean;
  };
};

export type PlatformSmsOverview = {
  /** Ko'rsatilgan oy `YYYY-MM`. Balans va Eskiz — doim hozirgi holat. */
  period: string;
  /** Eskiz hisobidagi pul; `null` — so'rab bo'lmadi. */
  eskiz: number | null;
  reserve: number;
  prepaidTotal: number;
  prepaidCompanies: number;
  /** Eskiz korxonalar puli + zaxira + tekin qoldiqdan qancha kam; 0 — yetadi, `null` — Eskiz javob bermadi. */
  shortfall: number | null;
  /** Shu oy hali ishlatilmagan tekin qismlar va ularning taxminiy narxi. */
  freeLeftParts: number;
  freeLeftCost: number;
  unconfirmedTopups: number;
  /** Narxi aniqlanmay qolgan xabarnomalar va ulardagi ushlangan pul. */
  unsettledPromos: { count: number; held: number };
  month: {
    spent: number;
    serviceSpent: number;
    promoSpent: number;
    toppedUp: number;
    topups: number;
    parts: number;
    freeParts: number;
    freeCostApprox: number;
    revenue: number;
    revenueApprox: boolean;
  };
  /** Sof foyda va qatorlari (backend `smsProfit`); `prev` — o'tgan oy. */
  profit: PlatformSmsProfit & { prev: PlatformSmsProfit };
  companies: PlatformSmsCompany[];
};

export type PlatformSmsProfit = {
  charged: number;
  chargedEskiz: number;
  markup: number;
  freeParts: number;
  freeCost: number;
  codeParts: number;
  codesCost: number;
  /** Eskiz shu oy haqiqatda yechgani; `null` — hisobotni olib bo'lmadi. */
  eskizTotal: number | null;
  /** Eskiz jami − biz bilgan qatorlar (xodim kodi, sinov SMS, taxmin farqi); ishorali. */
  other: number | null;
  gift: number;
  clickTopups: number;
  clickFee: number;
  clickFeePct: number | null;
  clickFeeMissing: boolean;
  /** Eskiz hisobotidagi qismlar soni; `null` — hisobot yo'q. */
  eskizParts: number | null;
  pendingHeld: number;
  net: number;
  approx: boolean;
};

export type PlatformSmsMessages = {
  company: { id: string; name: string };
  service: {
    id: string;
    at: string;
    kind: string;
    phoneTail: string;
    status: string;
    parts: number;
    billed: 'quota' | 'balance' | 'cleanet' | null;
    cost: number | null;
    error: string | null;
  }[];
  promo: {
    id: string;
    at: string | null;
    text: string | null;
    status: 'scheduled' | 'sending' | 'sent' | 'cancelled';
    total: number;
    sent: number;
    delivered: number;
    cost: number | null;
    held: number;
  }[];
};

export function usePlatformSmsOverview(month: string) {
  return useQuery({
    queryKey: ['platform', 'sms', 'overview', month],
    queryFn: () =>
      api
        .get<PlatformSmsOverview>('/platform/sms/overview', { params: { month } })
        .then((r) => r.data),
    placeholderData: (prev) => prev,
  });
}

export function usePlatformSmsMessages(companyId: string | null) {
  return useQuery({
    queryKey: ['platform', 'sms', 'messages', companyId],
    enabled: !!companyId,
    queryFn: () =>
      api
        .get<PlatformSmsMessages>(`/platform/sms/companies/${companyId}/messages`)
        .then((r) => r.data),
  });
}
