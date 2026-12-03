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

export type CustomerBonus = {
  /** Dastur yoqilganmi (xodim sozlamani o'qiy olmaydi — shu yerdan biladi). */
  enabled: boolean;
  available: number;
  nextExpiry: { amount: number; at: string } | null;
  history: BonusHistoryRow[];
  spent: { orderNumber: number; amount: number; at: string }[];
};

export type BonusSummary = { outstanding: number; customers: number; grantedThisMonth: number };

export const bonusApi = {
  program: () => api.get<BonusProgram>('/bonus/program').then((r) => r.data),
  updateProgram: (p: Omit<BonusProgram, 'enabledAt'>) => api.put<BonusProgram>('/bonus/program', p).then((r) => r.data),
  summary: () => api.get<BonusSummary>('/bonus/summary').then((r) => r.data),
  customer: (id: string) => api.get<CustomerBonus>(`/bonus/customers/${id}`).then((r) => r.data),
  grant: (id: string, amount: number, note: string) =>
    api.post<CustomerBonus>(`/bonus/customers/${id}/grant`, { amount, note }).then((r) => r.data),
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

export function useGrantBonus(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ amount, note }: { amount: number; note: string }) => bonusApi.grant(customerId, amount, note),
    onSuccess: (view) => {
      qc.setQueryData(keys.customer(customerId), view);
      void qc.invalidateQueries({ queryKey: keys.summary });
    },
    onError: appToast.fromError,
  });
}
