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
  };
};

export type PlatformSmsOverview = {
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
  month: {
    spent: number;
    serviceSpent: number;
    promoSpent: number;
    toppedUp: number;
    topups: number;
    parts: number;
    freeParts: number;
    freeCostApprox: number;
  };
  companies: PlatformSmsCompany[];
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

export function usePlatformSmsOverview() {
  return useQuery({
    queryKey: ['platform', 'sms', 'overview'],
    queryFn: () =>
      api.get<PlatformSmsOverview>('/platform/sms/overview').then((r) => r.data),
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
