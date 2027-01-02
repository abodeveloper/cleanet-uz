import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/utils';
import { paymentsApi, type AdvanceResult } from '../api/payments.api';

function invalidatePaymentQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.pendingHandover });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myPendingHandover });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.waiverRequests });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.waiverRequestsCount });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.waiverRequestHistory });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myLiabilities });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myLiabilitiesSummary });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myWaiversPending });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myWaiversHistory });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myWaiversPendingCount });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.staffLiabilities });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.staffLiabilitiesSummary });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.staffLiabilityWorkers });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
  queryClient.invalidateQueries({ queryKey: ['orders', 'detail'] });
  // Moliya sahifalari (Kirim ro'yxati + summary) to'lov tasdiqlangach yangilansin.
  queryClient.invalidateQueries({ queryKey: ['reports', 'finance'] });
}

export function usePendingHandovers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.pendingHandover,
    queryFn: paymentsApi.getPendingHandovers,
    enabled,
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
      note,
    }: {
      paymentId: string;
      amount?: number;
      /** Qisman qabulda majburiy — nega kam. */
      note?: string;
    }) => paymentsApi.confirmHandover(paymentId, amount, note),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.handoverConfirmed');
    },
    onError: appToast.fromError,
  });
}

export function useResolveDigitalHandover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      verifiedAmount,
      reason,
      note,
    }: {
      paymentId: string;
      verifiedAmount: number;
      reason?: string;
      note?: string;
    }) =>
      paymentsApi.resolveDigitalHandover(paymentId, {
        verifiedAmount,
        reason,
        note,
      }),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
      appToast.success('toast.payments.digitalHandoverResolved');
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
    mutationFn: paymentsApi.confirmDriverHandover,
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.driverHandoverConfirmed');
    },
    onError: (e) => {
      // Summa orada o'zgargan bo'lsa — yangi ro'yxat ko'rinsin.
      invalidatePaymentQueries(queryClient);
      appToast.fromError(e);
    },
  });
}

/** Topshirish dalillari: xatoda ham ro'yxat yangilanadi — summa orada o'zgargan bo'lishi mumkin. */
function useHandoverEvidence<T>(mutationFn: (v: T) => Promise<unknown>, toast: (v: T) => string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (_, v) => appToast.success(toast(v)),
    onError: appToast.fromError,
    onSettled: () => invalidatePaymentQueries(queryClient),
  });
}

/** Xodim: «Topshirdim» — ekranda ko'rgan summasi bilan. */
export const useHandOverCash = () =>
  useHandoverEvidence(paymentsApi.handOverCash, () => 'toast.payments.handedOver');

export const useUndoHandOver = () =>
  useHandoverEvidence<void>(paymentsApi.undoHandOver, () => 'toast.payments.handOverUndone');

/** Xodim: kassir kam qabul qilgan pulga javob. */
export const useAnswerShort = () =>
  useHandoverEvidence(
    ({ id, ...data }: { id: string; answer: 'agreed' | 'disputed'; note?: string }) =>
      paymentsApi.answerShort(id, data),
    (v) => (v.answer === 'agreed' ? 'toast.payments.shortAgreed' : 'toast.payments.shortDisputed'),
  );

/** Rahbar: qolgan pul kimda. */
export const useDecideShort = () =>
  useHandoverEvidence(
    ({ id, ...data }: { id: string; holder: 'cashier' | 'worker'; note?: string }) =>
      paymentsApi.decideShort(id, data),
    () => 'toast.payments.shortDecided',
  );

/**
 * Naqd olingach server ochiq Click havolasini qoldiqqa moslagan bo'lsa —
 * haydovchi bilsin: mijozdagi eski QR endi boshqa summada.
 */
function announceClickLinkFits(result: AdvanceResult | undefined) {
  for (const fit of result?.clickLinkFits ?? []) {
    if (fit.to == null) appToast.success('toast.payments.clickLinkClosed');
    else
      appToast.success('toast.payments.clickLinkShrunk', {
        amount: formatMoney(fit.to),
      });
  }
}

export function useCollectAdvance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      amount,
      paymentMethod,
      receiptUrl,
      lines,
    }: {
      orderId: string;
      amount?: number;
      paymentMethod?: string;
      receiptUrl?: string;
      lines?: {
        paymentMethod: string;
        amount: number;
        receiptUrl?: string;
        placeId?: string;
      }[];
    }) =>
      lines && lines.length > 0
        ? paymentsApi.collectAdvance(orderId, { lines })
        : paymentsApi.collectAdvance(orderId, {
            amount: amount!,
            paymentMethod: paymentMethod!,
            receiptUrl,
          }),
    onSuccess: (result) => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake-count'] });
      appToast.success('toast.payments.advanceCollected');
      announceClickLinkFits(result);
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
      placeId,
    }: {
      paymentId: string;
      amount: number;
      paymentMethod: string;
      receiptUrl?: string;
      placeId?: string | null;
    }) => paymentsApi.updateAdvance(paymentId, { amount, paymentMethod, receiptUrl, placeId }),
    onSuccess: (result) => {
      invalidatePaymentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake-count'] });
      appToast.success('toast.payments.advanceUpdated');
      announceClickLinkFits(result);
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
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake-count'] });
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
      amount?: number;
      paymentMethod?: string;
      lines?: Array<{
        paymentMethod: string;
        amount: number;
        receiptUrl?: string | null;
        placeId?: string;
      }>;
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

export function usePendingWaiverRequests(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.waiverRequests,
    queryFn: paymentsApi.getPendingWaiverRequests,
    enabled,
  });
}

export function usePendingWaiverRequestsCount(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.waiverRequestsCount,
    queryFn: paymentsApi.getPendingWaiverRequestsCount,
    enabled,
  });
}

export function useStaffLiabilitiesSummary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.staffLiabilitiesSummary,
    queryFn: paymentsApi.getStaffLiabilitiesSummary,
    enabled,
  });
}

export function useStaffLiabilityWorkers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.staffLiabilityWorkers,
    queryFn: paymentsApi.getStaffLiabilityWorkers,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useApproveWaiverRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => paymentsApi.approveWaiverRequest(id),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.waiverApproved');
    },
    onError: appToast.fromError,
  });
}

export function useRejectWaiverRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rejectReason }: { id: string; rejectReason: string }) =>
      paymentsApi.rejectWaiverRequest(id, rejectReason),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      appToast.success('toast.payments.waiverRejected');
    },
    onError: appToast.fromError,
  });
}

export function useMyLiabilitiesSummary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.myLiabilitiesSummary,
    queryFn: paymentsApi.getMyLiabilitiesSummary,
    enabled,
  });
}

export function useMyPendingWaivers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.myWaiversPending,
    queryFn: paymentsApi.getMyPendingWaivers,
    enabled,
  });
}

export function useMyWaiversPendingCount(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.myWaiversPendingCount,
    queryFn: paymentsApi.getMyWaiversPendingCount,
    enabled,
  });
}

export function useSettleStaffLiability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      method,
      note,
    }: {
      id: string;
      method: 'cash' | 'payroll';
      note?: string;
    }) => paymentsApi.settleStaffLiability(id, { method, note }),
    onSuccess: () => {
      invalidatePaymentQueries(queryClient);
      // «Ish haqidan» undirilsa xodim qoldig'i kamayadi.
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
      appToast.success('toast.payments.liabilitySettled');
    },
    onError: appToast.fromError,
  });
}

export function useUnresolvedClickPayments(enabled = true) {
  return useQuery({
    queryKey: ['payments', 'click-unresolved'],
    queryFn: paymentsApi.listUnresolvedClick,
    enabled,
    refetchInterval: 60_000,
  });
}

export function useReconcileClickPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      action,
    }: {
      paymentId: string;
      action: 'auto' | 'confirm' | 'reject';
    }) => paymentsApi.reconcileClick(paymentId, action),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: ['payments', 'click-unresolved'],
      });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      if (res.outcome === 'confirmed') {
        appToast.success('payment.clickOnline.reconcileConfirmed');
      } else if (res.outcome === 'rejected') {
        appToast.success('payment.clickOnline.reconcileRejected');
      } else {
        appToast.success('payment.clickOnline.reconcileUnchanged');
      }
    },
    onError: appToast.fromError,
  });
}
