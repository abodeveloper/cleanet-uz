import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * Mijoz bonus dasturi. Qoida backendda — `docs/agents/orders/bonus.md`;
 * bu yerda faqat ko'rsatish. Mobil ham shu modulni ishlatadi — UI import
 * qilinmaydi.
 */
export type BonusKind = 'kabinet' | 'birthday' | 'manual' | 'cashback' | 'referral';

export type BonusProgram = {
  enabled: boolean;
  cashbackPercent: number;
  maxPayPercent: number;
  validMonths: number;
  kabinetGift: number;
  birthdayGift: number;
  /** Server qo'yadi — oxirgi yoqilgan payt. */
  enabledAt: string | null;
};

export type BonusHistoryRow = {
  id: string;
  kind: BonusKind;
  amount: number;
  remaining: number;
  expiresAt: string;
  /** Muddati o'tib yonib ketgan qism. */
  burned: number;
  note: string | null;
  createdAt: string;
};

export type GiftReason = 'unhappy' | 'late' | 'damaged' | 'loyal' | 'other';

/** Xodim bergan sovg'a — mijoz sahifasidagi «Sovg'alar». */
export type CustomerGiftRow = {
  id: string;
  kind: 'discount' | 'bonus';
  bonusLotId: string | null;
  reason: GiftReason;
  rewardType: 'percent' | 'amount';
  rewardValue: number;
  expiresAt: string;
  createdAt: string;
  note: string | null;
  givenByName: string | null;
  forOrderNumber: number | null;
  /** `waiting` — keyingi buyurtmani kutmoqda; `in_order` — ochiq buyurtmada. */
  status: 'waiting' | 'in_order' | 'used' | 'expired' | 'revoked' | 'bonus';
  usedOrderNumber: number | null;
  /** Mijozga qaysi kanalda aytilgani; `null` — xabarsiz berilgan. */
  notified: { telegram: boolean; app: boolean } | null;
};

/** Aksiya yoki do'st mukofoti amalda qo'llangan buyurtma. */
export type CustomerPromoUse = {
  orderNumber: number;
  kind: string;
  name: string;
  code: string | null;
  referralRole: 'friend' | 'referrer' | null;
  amount: number;
  at: string;
};

export type GiveGiftInput = {
  kind: 'discount' | 'bonus';
  reason: GiftReason;
  rewardType?: 'percent' | 'amount';
  value: number;
  validDays?: number;
  orderId?: string;
  note?: string;
  notify: boolean;
};

export type CustomerBonus = {
  /** Dastur yoqilganmi (xodim sozlamani o'qiy olmaydi — shu yerdan biladi). */
  enabled: boolean;
  available: number;
  nextExpiry: { amount: number; at: string } | null;
  history: BonusHistoryRow[];
  spent: { orderNumber: number; amount: number; at: string }[];
  /** Sovg'a chegirmasining eng katta foizi (bonus dasturidagi chegara). */
  maxGiftPercent: number;
  gifts: CustomerGiftRow[];
  promos: CustomerPromoUse[];
};

export type BonusSummary = { outstanding: number; customers: number; grantedThisMonth: number };

export const bonusApi = {
  program: () => api.get<BonusProgram>('/bonus/program').then((r) => r.data),
  updateProgram: (p: Omit<BonusProgram, 'enabledAt'>) => api.put<BonusProgram>('/bonus/program', p).then((r) => r.data),
  summary: () => api.get<BonusSummary>('/bonus/summary').then((r) => r.data),
  customer: (id: string) => api.get<CustomerBonus>(`/bonus/customers/${id}`).then((r) => r.data),
  give: (id: string, input: GiveGiftInput) =>
    api.post<CustomerBonus>(`/bonus/customers/${id}/gifts`, input).then((r) => r.data),
  revoke: (giftId: string) => api.post<CustomerBonus>(`/bonus/gifts/${giftId}/revoke`).then((r) => r.data),
};

const keys = {
  all: ['bonus'] as const,
  program: ['bonus', 'program'] as const,
  summary: ['bonus', 'summary'] as const,
  customer: (id: string) => ['bonus', 'customer', id] as const,
};

export function useBonusProgram(enabled = true) {
  return useQuery({ queryKey: keys.program, queryFn: bonusApi.program, enabled });
}

export function useBonusSummary(enabled = true) {
  return useQuery({ queryKey: keys.summary, queryFn: bonusApi.summary, enabled });
}

export function useUpdateBonusProgram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: bonusApi.updateProgram,
    onSuccess: (p) => {
      qc.setQueryData(keys.program, p);
      void qc.invalidateQueries({ queryKey: keys.all });
    },
    onError: appToast.fromError,
  });
}

export function useCustomerBonus(customerId: string | undefined) {
  return useQuery({
    queryKey: keys.customer(customerId ?? ''),
    queryFn: () => bonusApi.customer(customerId!),
    enabled: !!customerId,
  });
}

export function useGiveGift(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GiveGiftInput) => bonusApi.give(customerId, input),
    onSuccess: (view) => {
      qc.setQueryData(keys.customer(customerId), view);
      void qc.invalidateQueries({ queryKey: keys.summary });
    },
    onError: appToast.fromError,
  });
}

export function useRevokeGift(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: bonusApi.revoke,
    onSuccess: (view) => qc.setQueryData(keys.customer(customerId), view),
    onError: appToast.fromError,
  });
}
