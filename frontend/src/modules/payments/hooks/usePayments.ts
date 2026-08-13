import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { paymentsApi } from '../api/payments.api';

function invalidatePaymentQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.pendingHandover });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myPendingHandover });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
  queryClient.invalidateQueries({ queryKey: ['orders', 'detail'] });
  // Moliya sahifalari (Kirim ro'yxati + summary) to'lov tasdiqlangach yangilansin.
  queryClient.invalidateQueries({ queryKey: ['reports', 'finance'] });
}

export function usePendingHandovers() {
  return useQuery({
    queryKey: queryKeys.payments.pendingHandover,
    queryFn: paymentsApi.getPendingHandovers,
  });
}

/** Haydovchi: o'zi yig'gan, kassa tasdig'ini kutayotgan to'lovlar. */
export function useMyPendingHandovers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.myPendingHandover,
    queryFn: paymentsApi.getMyPendingHandovers,
    enabled,
  });
}

export function useConfirmHandover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      amount,
    }: {
      paymentId: string;
      amount?: number;
    }) => paymentsApi.confirmHandover(paymentId, amount),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.handoverConfirmed');
    },
    onError: appToast.fromError,
  });
}

export function useRefundPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      amount,
      reason,
    }: {
      paymentId: string;
      amount?: number;
      reason: string;
    }) => paymentsApi.refundPayment(paymentId, { amount, reason }),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.refunded');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmDriverHandover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (driverId: string) => paymentsApi.confirmDriverHandover(driverId),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.driverHandoverConfirmed');
    },
    onError: appToast.fromError,
  });
}

export function useCollectAdvance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      amount,
      paymentMethod,
      receiptUrl,
    }: {
      orderId: string;
      amount: number;
      paymentMethod: string;
      receiptUrl?: string;
    }) => paymentsApi.collectAdvance(orderId, { amount, paymentMethod, receiptUrl }),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      appToast.success('toast.payments.advanceCollected');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateAdvance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      amount,
      paymentMethod,
      receiptUrl,
    }: {
      paymentId: string;
      amount: number;
      paymentMethod: string;
      receiptUrl?: string;
    }) => paymentsApi.updateAdvance(paymentId, { amount, paymentMethod, receiptUrl }),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      appToast.success('toast.payments.advanceUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useCancelAdvance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) => paymentsApi.cancelAdvance(paymentId),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      appToast.success('toast.payments.advanceCancelled');
    },
    onError: appToast.fromError,
  });
}

/** Chek (kvitansiya) rasmini yuklaydi va URL qaytaradi (click/terminal uchun). */
export function useUploadPaymentReceipt() {
  return useMutation({
    mutationFn: (file: File) => paymentsApi.uploadReceipt(file),
    onError: appToast.fromError,
  });
}

export function useDebtPayments(customerId: string, enabled = true) {
  return useQuery({
    queryKey: ['payments', 'debt', customerId],
    queryFn: () => paymentsApi.getDebtPayments(customerId),
    enabled: enabled && !!customerId,
  });
}

export function useCustomerPayments(customerId: string, enabled = true) {
  return useQuery({
    queryKey: ['payments', 'customer', customerId],
    queryFn: () => paymentsApi.getCustomerPayments(customerId),
    enabled: enabled && !!customerId,
  });
}

export function useRepayDebt(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      amount: number;
      paymentMethod?: string;
      waiveAmount?: number;
      waiveType?: string;
      waiveReason?: string;
    }) => paymentsApi.repayDebt(customerId, data),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['payments', 'debt', customerId] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({
        queryKey: queryKeys.customers.debtDueHistory(customerId),
      });
      appToast.success('toast.payments.debtRepaid');
    },
    onError: appToast.fromError,
  });
}
