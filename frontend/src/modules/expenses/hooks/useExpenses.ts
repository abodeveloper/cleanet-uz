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
