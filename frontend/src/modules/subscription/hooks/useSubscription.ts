import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { useAuthStore } from '@/stores/auth-store';
import { subscriptionApi } from '../api/subscription.api';
import type {
  EditInvoiceFormData,
  RenewSubscriptionFormData,
  UpdateSubscriptionPayload,
} from '../schemas/subscription.schema';

/**
 * Joriy korxona obunasi. Super adminning obunasi yo'q — so'rov yuborilmaydi.
 * Muddat kun sanog'i serverda hisoblanadi, shuning uchun vaqti-vaqti bilan
 * yangilanadi (foydalanuvchi sahifani ochiq qoldirib ketsa ham to'g'ri qoladi).
 */
export function useSubscriptionStatus() {
  const role = useAuthStore((s) => s.user?.role);
  const hasSession = useAuthStore((s) => Boolean(s.token));

  return useQuery({
    queryKey: queryKeys.subscription.status,
    queryFn: subscriptionApi.getStatus,
    enabled: hasSession && Boolean(role) && role !== 'super_admin',
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Yozuv amallari to'xtatilganmi (obuna tugagan/to'xtatilgan).
 *
 * Server baribir 402 qaytaradi — bu faqat UI uchun: bajarilmaydigan tugmani
 * bosib ovora bo'lishdan ko'ra, uni o'chirib qo'yish tushunarliroq.
 */
export function useSubscriptionWriteBlocked(): boolean {
  const { data } = useSubscriptionStatus();
  return data ? data.mode !== 'full' : false;
}

export function useMySubscriptionInvoices(enabled = true) {
  return useQuery({
    queryKey: queryKeys.subscription.myInvoices,
    queryFn: subscriptionApi.getMyInvoices,
    enabled,
  });
}

export function useCompanySubscription(companyId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.subscription.company(companyId ?? ''),
    queryFn: () => subscriptionApi.getCompany(companyId as string),
    enabled: Boolean(companyId),
  });
}

/** Obuna o'zgargach ro'yxat, statistika va karta birga yangilanadi. */
function useSubscriptionMutation<TVars>(
  companyId: string,
  fn: (vars: TVars) => Promise<unknown>,
  successKey: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.company(companyId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.companies.overview(companyId),
      });
      appToast.success(successKey);
    },
    onError: appToast.fromError,
  });
}

export function useRenewSubscription(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    (data: RenewSubscriptionFormData) => subscriptionApi.renew(companyId, data),
    'toast.subscription.renewed',
  );
}

export function useUpdateSubscription(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    (data: UpdateSubscriptionPayload) => subscriptionApi.update(companyId, data),
    'toast.subscription.updated',
  );
}

export function useSuspendSubscription(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    (reason: string | undefined) => subscriptionApi.suspend(companyId, reason),
    'toast.subscription.suspended',
  );
}

export function useResumeSubscription(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    () => subscriptionApi.resume(companyId),
    'toast.subscription.resumed',
  );
}

export function useUpdateInvoice(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    ({ invoiceId, data }: { invoiceId: string; data: EditInvoiceFormData }) =>
      subscriptionApi.updateInvoice(companyId, invoiceId, data),
    'toast.subscription.invoiceUpdated',
  );
}

export function useCancelInvoice(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    (invoiceId: string) => subscriptionApi.cancelInvoice(companyId, invoiceId),
    'toast.subscription.invoiceCancelled',
  );
}

export function useCancelSubscription(companyId: string) {
  return useSubscriptionMutation(
    companyId,
    (reason: string | undefined) => subscriptionApi.cancel(companyId, reason),
    'toast.subscription.cancelled',
  );
}
