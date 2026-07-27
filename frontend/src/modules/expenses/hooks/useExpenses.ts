import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { expensesApi, type CreateExpenseInput } from '../api/expenses.api';

function invalidateExpenses(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.reports.financeSummary });
}

export function useExpenseSummary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.expenses.summary,
    queryFn: expensesApi.getSummary,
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
