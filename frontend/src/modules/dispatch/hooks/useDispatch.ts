import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { queryKeys } from '@/api';
import { dispatchApi } from '../api/dispatch.api';
import type { DispatchLeg, DriverReturnReason } from '../types';

const KEY = ['dispatch'] as const;
const DUTY_KEY = [...queryKeys.orders.all, 'driver-duty'] as const;

/** Buyurtma ro'yxatlari, vazifalar va logistika taxtasi — taqsimlashdan keyin. */
function invalidateWork(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: queryKeys.orders.all });
  qc.invalidateQueries({ queryKey: queryKeys.orders.tasksSummary });
  qc.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
  qc.invalidateQueries({ queryKey: ['operations'] });
  qc.invalidateQueries({ queryKey: [...KEY, 'transfers'] });
}

export function useDispatchSettings(enabled = true) {
  return useQuery({ queryKey: [...KEY, 'settings'], queryFn: dispatchApi.settings, enabled });
}

export function useSaveDispatchSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: dispatchApi.saveSettings,
    onSuccess: (rules) => {
      qc.setQueryData([...KEY, 'settings'], rules);
      appToast.success('dispatch.settings.saved');
    },
    onError: appToast.fromError,
  });
}

/** «Kimga berish» tavsiyasi — oyna ochiq paytda. */
export function useDriverSuggestions(orderId: string | null, leg: DispatchLeg, enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'suggestions', orderId, leg],
    queryFn: () => dispatchApi.suggestions(orderId!, leg),
    enabled: enabled && !!orderId,
    staleTime: 30_000,
  });
}

export function useReturnRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { orderId: string; leg: DispatchLeg; reason: DriverReturnReason; note?: string }) =>
      dispatchApi.returnRequest(v.orderId, { leg: v.leg, reason: v.reason, note: v.note }),
    onSuccess: () => {
      invalidateWork(qc);
      appToast.success('dispatch.return.requested');
    },
    onError: appToast.fromError,
  });
}

/** Haydovchining bugungi ish kuni. */
export function useMyDuty(enabled = true) {
  return useQuery({
    // Buyurtmalar kaliti ostida: yo'lga chiqish va boshqa ish amallari ish
    // kunini serverda o'zi ochadi — `invalidateWork` qatorni darrov yangilasin.
    queryKey: DUTY_KEY,
    queryFn: dispatchApi.myDuty,
    enabled,
    refetchInterval: 60_000,
  });
}

/** «Ishni boshlash» / «Ishni tugatish» — tizim buyurtma berishni boshlaydi / to'xtatadi. */
export function useDutyAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: 'start' | 'end') =>
      action === 'start' ? dispatchApi.startDuty() : dispatchApi.endDuty(),
    onSuccess: (duty, action) => {
      qc.setQueryData(DUTY_KEY, duty);
      invalidateWork(qc);
      // Ish tugadi — mashina navbati va safar ham yopildi (safar
      // `orders` kaliti ostida, `invalidateWork` yangilaydi).
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success(action === 'start' ? 'dispatch.duty.started' : 'dispatch.duty.ended');
    },
    onError: appToast.fromError,
  });
}

/** «Haydovchilarni chaqirish» — taxtadagi haydovchi ehtiyoji qatoridan. */
export function useCallDrivers() {
  return useMutation({
    mutationFn: dispatchApi.callDrivers,
    onSuccess: (r) => appToast.success('dispatch.call.done', { count: r.called }),
    onError: appToast.fromError,
  });
}

/** Dispetcher qaytarish so'rovini rad etadi — buyurtma haydovchida qoladi. */
export function useRejectReturnRequest(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; note?: string }) => dispatchApi.rejectReturnRequest(v.id, v.note),
    onSuccess: () => {
      invalidateWork(qc);
      appToast.success('dispatch.returnReject.done');
      onDone?.();
    },
    onError: appToast.fromError,
  });
}

/** Menga kelgan / men yuborgan berish takliflari — tez-tez yangilanadi (15 daqiqa muddat). */
export function useMyTransfers(enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'transfers'],
    queryFn: dispatchApi.myTransfers,
    enabled,
    refetchInterval: 30_000,
  });
}

export function useTransferTargets(orderId: string | null, leg: DispatchLeg, enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'transfer-targets', orderId, leg],
    queryFn: () => dispatchApi.transferTargets(orderId!, leg),
    enabled: enabled && !!orderId,
  });
}

export function useCreateTransfer(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { orderId: string; leg: DispatchLeg; toDriverId: string; note?: string }) =>
      dispatchApi.createTransfer(v.orderId, { leg: v.leg, toDriverId: v.toDriverId, note: v.note }),
    onSuccess: () => {
      invalidateWork(qc);
      appToast.success('dispatch.transfer.sent');
      onDone?.();
    },
    onError: appToast.fromError,
  });
}

export function useAnswerTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; action: 'accept' | 'reject' | 'cancel' }) =>
      v.action === 'accept'
        ? dispatchApi.acceptTransfer(v.id)
        : v.action === 'reject'
          ? dispatchApi.rejectTransfer(v.id)
          : dispatchApi.cancelTransfer(v.id),
    onSuccess: (_d, v) => {
      invalidateWork(qc);
      appToast.success(`dispatch.transfer.done.${v.action}`);
    },
    onError: appToast.fromError,
  });
}
