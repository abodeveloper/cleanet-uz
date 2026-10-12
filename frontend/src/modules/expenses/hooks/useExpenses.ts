import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import {
  expensesApi,
  type CreateExpenseInput,
  type ExpenseSummaryParams,
} from '../api/expenses.api';

function invalidateExpenses(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.reports.financeSummary });
  // Cho'ntak chiqimi xodim QOLDIG'IGA kiradi — xodim hisoblari va «Maosh
  // berish» ro'yxati eski summada qolmasin.
  queryClient.invalidateQueries({ queryKey: ['payroll'] });
}

export function useExpenseSummary(
  enabled = true,
  params?: ExpenseSummaryParams,
) {
  return useQuery({
    // Sana oralig'i kalitning bir qismi — aks holda filtr o'zgarganda
    // eski davr raqamlari keshdan ko'rinib turardi.
    queryKey: [...queryKeys.expenses.summary, params ?? null],
    queryFn: () => expensesApi.getSummary(params),
    enabled,
  });
}

export function useExpensePendingCount(enabled = true) {
  return useQuery({
    queryKey: queryKeys.expenses.pendingCount,
    queryFn: expensesApi.getPendingCount,
    enabled,
  });
}

export function useExpensePayers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.expenses.payers,
    queryFn: expensesApi.listPayers,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateExpenseInput) => expensesApi.create(input),
    onSuccess: () => {
      invalidateExpenses(queryClient);
      appToast.success('toast.expenses.created');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CreateExpenseInput }) =>
      expensesApi.update(id, input),
    onSuccess: () => {
      invalidateExpenses(queryClient);
      appToast.success('toast.expenses.updated');
    },
    onError: appToast.fromError,
  });
}

export function useDeleteExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => expensesApi.remove(id),
    onSuccess: () => {
      invalidateExpenses(queryClient);
      appToast.success('toast.expenses.deleted');
    },
    onError: appToast.fromError,
  });
}

export function useApproveExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => expensesApi.approve(id),
    onSuccess: () => {
      invalidateExpenses(queryClient);
      appToast.success('toast.expenses.approved');
    },
    onError: appToast.fromError,
  });
}

export function useRejectExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      expensesApi.reject(id, reason),
    onSuccess: () => {
      invalidateExpenses(queryClient);
      appToast.success('toast.expenses.rejected');
    },
    onError: appToast.fromError,
  });
}

export function useUploadReceipt() {
  return useMutation({
    mutationFn: (file: File) => expensesApi.uploadReceipt(file),
    onError: appToast.fromError,
  });
}

/**
 * Rahbar kassir ishlaydigan kassadan yozgan chiqimlar — kassir tasdiqlaydi.
 * «Kassalar» va «Kunlik yopish» sahifalari ulashadi (kesh bitta).
 */
export function useCashAckExpenses(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.expenses.all, 'cash-ack'],
    queryFn: expensesApi.listCashAcks,
    enabled,
  });
}

/** Kassir: «Pul berildi» yoki «Rad etish» — kassa hisobi ham o'zgaradi. */
export function useCashAckExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; accept: boolean; reason?: string }) =>
      expensesApi.cashAck(v.id, v.accept, v.reason),
    onSuccess: (_d, v) => {
      invalidateExpenses(queryClient);
      queryClient.invalidateQueries({ queryKey: ['money'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success(v.accept ? 'toast.expenses.cashGiven' : 'toast.expenses.rejected');
    },
    onError: appToast.fromError,
  });
}

/** «Ko'rib chiqish» tabining soni (rahbar). */
export function useExpenseCheckCount(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.expenses.all, 'check-count'],
    queryFn: expensesApi.getCheckCount,
    enabled,
  });
}

/**
 * Rahbar chiqimni ko'rib chiqadi: to'g'ri / xato yozuv / asossiz sarf.
 * «Xato yozuv» kassa hisobini o'zgartiradi (pul qaytadi yoki yopilgan kun
 * farqi izohlanadi) — kassa so'rovlari ham yangilanadi.
 */
export function useCheckExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; result: 'ok' | 'error' | 'unjustified'; note?: string }) =>
      expensesApi.check(v.id, v.result, v.note),
    onSuccess: (_d, v) => {
      invalidateExpenses(queryClient);
      queryClient.invalidateQueries({ queryKey: ['money'] });
      queryClient.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success(`toast.expenses.check.${v.result}`);
    },
    onError: appToast.fromError,
  });
}
