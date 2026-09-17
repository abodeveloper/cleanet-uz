import { useEffect, useRef, useState } from 'react';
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

export function useClickSubscriptionCheckout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { months?: number }) =>
      subscriptionApi.clickCheckout(data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.myInvoices,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.status,
      });
    },
    onError: appToast.fromError,
  });
}

/**
 * Click'dan qaytgandan keyingi holat.
 *
 * `idle` — qaytish emas; `pending` — to'lov tasdig'i kutilmoqda;
 * `confirmed` — to'lov tushdi; `timeout` — kutish tugadi, xabar kelmadi.
 */
export type ClickReturnState = 'idle' | 'pending' | 'confirmed' | 'timeout';

/** Yaqinda to'langan deb sanaladigan oyna — sahifa qayta yuklansa ham ishlaydi. */
const CLICK_RECENT_PAYMENT_MS = 30 * 60 * 1000;
/** Tasdiqni qancha kutamiz (webhook odatda bir necha soniyada keladi). */
const CLICK_CONFIRM_TIMEOUT_MS = 90 * 1000;
const CLICK_POLL_MS = 3000;

/**
 * Click to'lov sahifasidan qaytgan foydalanuvchini kutib olish.
 *
 * Ilgari backend `return_url` ga `?paid=1` qo'shardi-yu, uni HECH KIM
 * o'qimasdi: odam to'lab qaytar va o'sha eski, keshdagi sahifani ko'rardi —
 * «to'lov o'tdimi?» degan savol javobsiz qolardi.
 *
 * Tasdiq BIZDA emas, Click webhook'ida: pul o'tgani bilan obuna bir zumda
 * uzaymaydi. Shuning uchun qaytishda darhol «tasdiqlanmoqda» deyiladi va
 * ma'lumot qisqa oraliqda so'rab turiladi.
 *
 * Signal — `daysLeft` yoki sana FARQI emas, **yaqinda to'langan Click
 * yozuvi**: qaytish to'liq sahifa yuklanishi bo'lgani uchun so'rov allaqachon
 * yangi qiymat bilan kelishi mumkin va farqni kutish abadiy osilib qolardi.
 */
export function useClickPaymentReturn(active: boolean): ClickReturnState {
  const queryClient = useQueryClient();
  const [state, setState] = useState<ClickReturnState>('idle');
  const startedAtRef = useRef<number | null>(null);
  const { data: invoices } = useMySubscriptionInvoices(active);

  useEffect(() => {
    if (!active) {
      setState('idle');
      startedAtRef.current = null;
      return;
    }
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now();
      setState('pending');
    }
  }, [active]);

  // Tasdiq kelganmi — har javobda tekshiriladi.
  useEffect(() => {
    if (!active || !invoices) return;
    const since = Date.now() - CLICK_RECENT_PAYMENT_MS;
    const paid = invoices.some(
      (row) =>
        row.method === 'click' &&
        row.paidAt !== null &&
        new Date(row.paidAt).getTime() >= since,
    );
    if (paid) setState('confirmed');
  }, [active, invoices]);

  // Kutish: webhook kelguncha so'rab turamiz, keyin to'xtaymiz.
  useEffect(() => {
    if (!active || state !== 'pending') return;
    const timer = setInterval(() => {
      if (
        startedAtRef.current !== null &&
        Date.now() - startedAtRef.current > CLICK_CONFIRM_TIMEOUT_MS
      ) {
        setState('timeout');
        return;
      }
      void queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.myInvoices,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.status,
      });
    }, CLICK_POLL_MS);
    return () => clearInterval(timer);
  }, [active, state, queryClient]);

  // Tasdiq kelgach obuna holati ham yangilanadi (banner va blok ekrani).
  useEffect(() => {
    if (state !== 'confirmed') return;
    void queryClient.invalidateQueries({
      queryKey: queryKeys.subscription.status,
    });
  }, [state, queryClient]);

  return state;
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
