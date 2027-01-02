import { translate } from '@/i18n';
import { withPayName } from '@/modules/payments/utils/pay-name';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { moneyApi } from './api';
import type {
  CreateMoneyTransferInput,
  CreateOwnerMovementInput,
  MoneyTransfer,
  PlaceStatementPeriod,
  SaveCardInput,
} from './types';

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
    (v: { id: string; note: string }) => moneyApi.reject(v.id, v.note),
    () => 'cashboxes.toast.rejected',
  );
}

export function useCancelMoneyTransfer() {
  return useMoneyMutation((id: string) => moneyApi.cancel(id), () => 'cashboxes.toast.cancelled');
}

/**
 * «Rahbar kassasidagi pul qutidami?» savoliga javob. «Ha» — pul Asosiy
 * kassaga topshiriladi (kassir qabul qilgach o'tadi), «yo'q» — hech narsa
 * ko'chmaydi; ikkala holda savol qayta chiqmaydi.
 */
export function useAnswerMoveHint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: moneyApi.answerMoveHint,
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success(v.inDrawer ? 'cashboxes.moveHint.toastMoved' : 'cashboxes.moveHint.toastKept');
    },
    onError: appToast.fromError,
  });
}

/** Kassaning smena topshirishlari (kassa-model.md, 6-qoida). */
export function useCashShifts(placeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'shifts', placeId],
    queryFn: () => moneyApi.shifts(placeId as string),
    enabled: !!placeId && enabled,
  });
}

/** Smena amallari kassa balansini va kun hisobini o'zgartiradi. */
function useShiftMutation<V>(fn: (v: V) => Promise<unknown>, toast: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success(toast);
    },
    onError: appToast.fromError,
  });
}

export const useCountShift = () =>
  useShiftMutation(moneyApi.countShift, 'cashboxes.shift.toast.counted');
export const useAcceptShift = () =>
  useShiftMutation(moneyApi.acceptShift, 'cashboxes.shift.toast.accepted');
export const useRejectShift = () =>
  useShiftMutation(moneyApi.rejectShift, 'cashboxes.shift.toast.rejected');
export const useCancelShift = () =>
  useShiftMutation(moneyApi.cancelShift, 'cashboxes.shift.toast.cancelled');

/** «Bank qo'shish» (rahbar) — korxonaning hisob raqami bor. */
export function useAddBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: moneyApi.addBank,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success('cashboxes.bank.toast');
    },
    onError: appToast.fromError,
  });
}

/** Karta qo'shish / tahrirlash / arxivlash (rahbar). */
export function useSaveCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; input: SaveCardInput; kind?: 'card' | 'cash_drawer' }) =>
      v.id
        ? moneyApi.updateCard(v.id, v.input, v.kind)
        : moneyApi.createCard(v.input, v.kind),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success(
        v.input.archived ? 'cashboxes.toast.cardArchived' : 'cashboxes.toast.cardSaved',
      );
    },
    onError: appToast.fromError,
  });
}

/** Kassa tarixi. `['money']` ostida — har pul harakatidan keyin yangilanadi. */
export function usePlaceStatement(
  id: string | undefined,
  range: PlaceStatementPeriod | { date: string },
) {
  return useQuery({
    queryKey: [KEY, 'statement', id, range],
    queryFn: () => moneyApi.placeStatement(id as string, range),
    enabled: !!id,
  });
}

export function useOwnerMovements(enabled = true) {
  return useQuery({ queryKey: [KEY, 'owner'], queryFn: moneyApi.ownerMovements, enabled });
}

export function useOwnerSummary(enabled = true) {
  return useQuery({ queryKey: [KEY, 'owner-summary'], queryFn: moneyApi.ownerSummary, enabled });
}

export function useSetOwnerReserve() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: moneyApi.setOwnerReserve,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'owner-summary'] });
      appToast.success('cashboxes.owner.reserveToast');
    },
    onError: appToast.fromError,
  });
}

/** Rahbar puli kassa balansini, daftarni va kunlik yopishni o'zgartiradi. */
function useOwnerMutation<V>(fn: (v: V) => Promise<unknown>, toast: (v: V) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success(toast(v));
    },
    onError: appToast.fromError,
  });
}

export function useCreateOwnerMovement() {
  return useOwnerMutation(
    (input: CreateOwnerMovementInput) => moneyApi.createOwnerMovement(input),
    (v) => `cashboxes.owner.toast.${v.kind}`,
  );
}

export function useCancelOwnerMovement() {
  return useOwnerMutation(moneyApi.cancelOwnerMovement, () => 'cashboxes.owner.toast.cancelled');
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
      qc.invalidateQueries({ queryKey: ['readiness'] });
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
    onSuccess: (_data, input) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['expenses'] });
      appToast.success(withPayName(translate('cashboxes.toast.clickSettled'), input.kind));
    },
    onError: appToast.fromError,
  });
}
