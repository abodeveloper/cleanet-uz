import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { moneyApi } from './api';
import type { CreateMoneyTransferInput, MoneyTransfer, SaveCardInput } from './types';

const KEY = 'money';

export function useMoneyPlaces(enabled = true) {
  return useQuery({ queryKey: [KEY, 'places'], queryFn: moneyApi.places, enabled });
}

export function useMoneyTransfers(scope: 'pending' | 'history', enabled = true) {
  return useQuery({
    queryKey: [KEY, 'transfers', scope],
    queryFn: () => moneyApi.transfers(scope),
    enabled,
  });
}

/**
 * Faol kartalar — kartaga o'tkazmani kiritadigan har kim uchun (haydovchi
 * ham): mijoz qaysi kartaga o'tkazganini tanlaydi. Balanssiz.
 */
export function useActiveCards(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'cards'],
    queryFn: moneyApi.activeCards,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Menga kelgan, qabul kutayotgan pul soni — «Kassalar» badge'i. Sahifa
 * bilan BIR XIL so'rov (kesh umumiy), faqat sanaladi. Real vaqt xabari
 * kelganda `['money']` yangilanadi; zaxira — daqiqada bir.
 */
export function useMoneyIncomingCount(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'transfers', 'pending'],
    queryFn: () => moneyApi.transfers('pending'),
    select: (rows) => rows.filter((t) => t.canConfirm).length,
    enabled,
    refetchInterval: 60_000,
  });
}

/**
 * O'tkazma kassalar balansini, kunlik kassa hisobini va defterni
 * o'zgartiradi — uchalasi ham yangilanadi.
 */
function useMoneyMutation<V>(
  fn: (v: V) => Promise<MoneyTransfer>,
  toast: (t: MoneyTransfer) => string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success(toast(t));
    },
    onError: appToast.fromError,
  });
}

export function useCreateMoneyTransfer() {
  return useMoneyMutation(
    (input: CreateMoneyTransferInput) => moneyApi.create(input),
    // Oluvchi kassani ham o'zi boshqarsa server darhol tasdiqlaydi.
    (t) => (t.status === 'confirmed' ? 'cashboxes.toast.moved' : 'cashboxes.toast.sent'),
  );
}

export function useConfirmMoneyTransfer() {
  return useMoneyMutation((id: string) => moneyApi.confirm(id), () => 'cashboxes.toast.confirmed');
}

export function useRejectMoneyTransfer() {
  return useMoneyMutation(
    (v: { id: string; note?: string }) => moneyApi.reject(v.id, v.note),
    () => 'cashboxes.toast.rejected',
  );
}

export function useCancelMoneyTransfer() {
  return useMoneyMutation((id: string) => moneyApi.cancel(id), () => 'cashboxes.toast.cancelled');
}

/** Karta qo'shish / tahrirlash / arxivlash (rahbar). */
export function useSaveCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; input: SaveCardInput }) =>
      v.id ? moneyApi.updateCard(v.id, v.input) : moneyApi.createCard(v.input),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success(
        v.input.archived ? 'cashboxes.toast.cardArchived' : 'cashboxes.toast.cardSaved',
      );
    },
    onError: appToast.fromError,
  });
}

/**
 * Boshlang'ich qoldiq (rahbar). Balans, daftar va kunlik yopishning
 * «kun boshidagi pul» qatori o'zgaradi.
 */
export function useSetOpeningBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: moneyApi.setOpening,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success('cashboxes.opening.toast');
    },
    onError: appToast.fromError,
  });
}

/**
 * Click → bank tushumi: bankka tushgan summa + ushlangan komissiya.
 * Komissiya chiqim bo'lib yoziladi — chiqimlar ham yangilanadi.
 */
export function useSettleClick() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: moneyApi.settleClick,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['expenses'] });
      appToast.success('cashboxes.toast.clickSettled');
    },
    onError: appToast.fromError,
  });
}
