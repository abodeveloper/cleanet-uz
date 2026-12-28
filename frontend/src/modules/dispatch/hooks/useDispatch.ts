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

/** «Tavsiya bo'yicha berish» rejasi — oyna ochilganda bir marta hisoblanadi. */
export function useDispatchPlan(orders: { id: string; leg: DispatchLeg }[]) {
  return useQuery({
    queryKey: ['dispatch', 'plan', orders.map((o) => `${o.id}:${o.leg}`)],
    queryFn: () => dispatchApi.plan(orders),
    // Dispetcher ko'rib turgan ro'yxat o'z-o'zidan almashmasin.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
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

/** Tez joy (3 soniya, eski qiymat ham bo'ladi): bo'lmasa ish baribir boshlanadi. */
function quickPosition(): Promise<{ lat: number; lng: number } | null> {
  const geo = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { timeout: 3000, maximumAge: 600_000 },
    );
  });
}

/** «Ishni boshlash» / «Ishni tugatish» — tizim buyurtma berishni boshlaydi / to'xtatadi. */
export function useDutyAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (action: 'start' | 'end') =>
      action === 'start' ? dispatchApi.startDuty(await quickPosition()) : dispatchApi.endDuty(),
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

/** «Oxirgi buyurtmalar» — tizim yangi bermaydi; qaytarib yoqiladi. */
export function useLastOrders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => dispatchApi.setLastOrders(on),
    onSuccess: (duty, on) => {
      qc.setQueryData(DUTY_KEY, duty);
      appToast.success(on ? 'dispatch.duty.lastOrdersSaved' : 'dispatch.duty.lastOrdersResumed');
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
