import { queryKeys } from '@/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import type {
  DriverLocation,
  VehicleEngineCommandInput,
  VehicleInput,
  VehicleZoneInput,
} from '../types';
import { driverTrackingApi } from '../api/driver-tracking.api';
import { visitDistanceText } from '../utils/order-visit';

/** Telefon har 30 soniyada yuboradi — xarita ham shu ritmda yangilanadi. */
const LIVE_REFETCH_MS = 30_000;

export function useDriversLive(enabled = true) {
  return useQuery({
    queryKey: ['driver-tracking', 'live'],
    queryFn: driverTrackingApi.live,
    enabled,
    refetchInterval: LIVE_REFETCH_MS,
  });
}

/**
 * Mashina GPS / telefon / sex — ixtiyoriy. Prod’da hali bo‘lmasa xarita
 * mijoz pinlarini `useDriverMapStops` orqali baribir ko‘rsatadi.
 */
export function useDriverMyMap(enabled = true) {
  return useQuery({
    queryKey: ['driver-tracking', 'my-map'],
    queryFn: driverTrackingApi.myMap,
    enabled,
    refetchInterval: LIVE_REFETCH_MS,
    retry: false,
  });
}

/** Navbatdagi buyurtma tanlanganda — eng yaqin bo'sh haydovchilar (jonli xarita bilan bir ritmda). */
export function useNearestFree(orderId: string | null) {
  return useQuery({
    queryKey: ['driver-tracking', 'nearest', orderId],
    queryFn: () => driverTrackingApi.nearestFree(orderId!),
    enabled: Boolean(orderId),
    refetchInterval: LIVE_REFETCH_MS,
  });
}

export function useDriverDayHistory(userId: string | null, date: string) {
  return useQuery({
    queryKey: ['driver-tracking', 'history', userId, date],
    queryFn: () => driverTrackingApi.history(userId!, date),
    enabled: Boolean(userId),
    refetchInterval: LIVE_REFETCH_MS,
  });
}

/** Bugungi yo'l jonli kuzatishda — mashina belgisi bilan bir ritmda (10 s). */
const LIVE_ROUTE_REFETCH_MS = 10_000;

/** Toshkent biznes kuni `YYYY-MM-DD` (brauzer mintaqasiga qaramaydi). */
const tashkentToday = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

export function useVehicleDayHistory(id: string | null, date: string) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicle-history', id, date],
    queryFn: () => driverTrackingApi.vehicleHistory(id!, date),
    enabled: Boolean(id),
    // Bugun — jonli (yo'l mashina bilan birga uzayadi); o'tgan kun o'zgarmaydi.
    refetchInterval: date === tashkentToday() ? LIVE_ROUTE_REFETCH_MS : false,
  });
}

/** Sozlash oynasi ochiq turganda — tracker birinchi signalini kutadi. */
export function useVehicles(enabled: boolean) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicles'],
    queryFn: driverTrackingApi.vehicles,
    enabled,
    refetchInterval: 10_000,
  });
}

export function useVehicleTrackerSetup(enabled: boolean) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicle-setup'],
    queryFn: driverTrackingApi.vehicleSetup,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useVehicleReport(month: string) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicle-report', month],
    queryFn: () => driverTrackingApi.vehicleReport(month),
    placeholderData: (prev) => prev,
  });
}

export function useVehicleRules(enabled: boolean) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicle-rules'],
    queryFn: driverTrackingApi.vehicleRules,
    enabled,
  });
}

export function useSaveVehicleRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: driverTrackingApi.saveVehicleRules,
    onSuccess: (rules) => {
      qc.setQueryData(['driver-tracking', 'vehicle-rules'], rules);
      appToast.success('vehicles.rules.saved');
    },
    onError: appToast.fromError,
  });
}

/** Hududlar — xaritalar ham, sozlama ham shu kalitdan o'qiydi. */
export function useVehicleZones(enabled = true) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicle-zones'],
    queryFn: driverTrackingApi.vehicleZones,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useSaveVehicleZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string | null; input: VehicleZoneInput }) =>
      driverTrackingApi.saveVehicleZone(v.id, v.input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['driver-tracking', 'vehicle-zones'] });
      appToast.success('vehicles.zones.saved');
    },
    onError: appToast.fromError,
  });
}

export function useRemoveVehicleZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: driverTrackingApi.removeVehicleZone,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['driver-tracking', 'vehicle-zones'] });
      appToast.success('vehicles.zones.removed');
    },
    onError: appToast.fromError,
  });
}

export function useSaveVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string | null; input: VehicleInput }) =>
      driverTrackingApi.saveVehicle(v.id, v.input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success('vehicles.toast.saved');
    },
    onError: appToast.fromError,
  });
}

export function useArchivedVehicles(enabled: boolean) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicles', 'archived'],
    queryFn: driverTrackingApi.archivedVehicles,
    enabled,
  });
}

export function useArchiveVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: driverTrackingApi.archiveVehicle,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success('vehicles.toast.archived');
    },
    onError: appToast.fromError,
  });
}

export function useRestoreVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: driverTrackingApi.restoreVehicle,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success('vehicles.toast.restored');
    },
    onError: appToast.fromError,
  });
}

export function useAssignVehicleDriver() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; driverId: string | null; reason: string; confirmRoadOrders?: boolean }) =>
      driverTrackingApi.assignVehicleDriver(v.id, {
        driverId: v.driverId,
        reason: v.reason,
        confirmRoadOrders: v.confirmRoadOrders,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success('vehicles.toast.driverChanged');
    },
    onError: appToast.fromError,
  });
}

export function useVehicleEngineCommand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; input: VehicleEngineCommandInput }) =>
      driverTrackingApi.vehicleEngineCommand(v.id, v.input),
    onSuccess: (_data, v) => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success(
        v.input.channel === 'sms'
          ? 'vehicles.engine.toast.smsSaved'
          : v.input.action === 'stop'
            ? 'vehicles.engine.toast.stopSent'
            : 'vehicles.engine.toast.resumeSent',
      );
    },
    onError: appToast.fromError,
  });
}

/**
 * «Yetib keldim». Joyni har platforma o'zi oladi (web — brauzer, mobil —
 * expo-location) va bu yerga beradi; olinmasa ham amal o'tadi — server
 * tracker yoki telefon kuzatuvidagi oxirgi joyni ishlatadi.
 */
export function useMarkArrived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      orderId: string;
      position?: { lat: number; lng: number; accuracy?: number | null } | null;
    }) => driverTrackingApi.markArrived(input.orderId, input.position),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      void qc.invalidateQueries({ queryKey: ['driver-tracking', 'order-visits'] });
      if (res.far && res.distanceM != null) {
        appToast.success('tasks.actions.arrivedSavedFar', {
          distance: visitDistanceText(res.distanceM),
        });
      } else {
        appToast.success(
          res.leg === 'delivery'
            ? 'tasks.actions.arrivedSavedDelivery'
            : 'tasks.actions.arrivedSavedPickup',
        );
      }
    },
    onError: appToast.fromError,
  });
}

/** Buyurtma tashrifi — jonli bosqichda har daqiqa (skaner ham daqiqada ishlaydi). */
export function useOrderVisits(orderId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['driver-tracking', 'order-visits', orderId],
    queryFn: () => driverTrackingApi.orderVisits(orderId!),
    enabled: Boolean(orderId) && enabled,
    refetchInterval: 60_000,
  });
}

const MY_VEHICLE_KEY = ['driver-tracking', 'mine'] as const;

export function useMyVehicle(enabled: boolean) {
  return useQuery({
    queryKey: MY_VEHICLE_KEY,
    queryFn: driverTrackingApi.myVehicle,
    enabled,
    // Xaritada «men» yangilanishi uchun — tracker ~10–30 s da yozadi.
    refetchInterval: enabled ? LIVE_REFETCH_MS : false,
  });
}

/**
 * Mashinani olish. To'silsa (band, begona, uzoqda) xato EMAS — natija
 * `outcome.status = 'blocked'` bilan qaytadi va oyna sababini aytib,
 * «So'rov yuborish» ni taklif qiladi.
 */
export function usePickMyVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { vehicleId: string | null; location: DriverLocation | null }) =>
      driverTrackingApi.pickMyVehicle(v.vehicleId, v.location),
    onSuccess: (data) => {
      qc.setQueryData(MY_VEHICLE_KEY, data);
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      // Buzilgan mashinadan tushdi — «Hozir» yana reysni ko'rsatadi.
      qc.invalidateQueries({ queryKey: queryKeys.orders.all });
      // Mashinani o'zi oldi — server ish kunini ochdi.
      qc.invalidateQueries({ queryKey: ['orders', 'driver-duty'] });
    },
    onError: appToast.fromError,
  });
}

export function useRequestMyVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { vehicleId: string; location: DriverLocation | null; note: string | null }) =>
      driverTrackingApi.requestMyVehicle(v.vehicleId, v.location, v.note),
    onSuccess: (data) => {
      qc.setQueryData(MY_VEHICLE_KEY, data);
      appToast.success('vehicles.handover.sent');
    },
    onError: appToast.fromError,
  });
}

export function useCancelVehicleRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: driverTrackingApi.cancelVehicleRequest,
    onSuccess: (data) => qc.setQueryData(MY_VEHICLE_KEY, data),
    onError: appToast.fromError,
  });
}

/** «Berdim» / «Rad etish» — haydovchi «Mashinam» da ham, rahbar mashina sahifasida ham. */
export function useDecideVehicleRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; approve: boolean; note?: string; confirmRoadOrders?: boolean }) =>
      driverTrackingApi.decideVehicleRequest(v.id, {
        approve: v.approve,
        note: v.note,
        confirmRoadOrders: v.confirmRoadOrders,
      }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      qc.invalidateQueries({ queryKey: ['orders', 'driver-duty'] });
      appToast.success(v.approve ? 'vehicles.handover.approvedToast' : 'vehicles.handover.rejectedToast');
    },
    onError: appToast.fromError,
  });
}

export function useVehicleRequests(vehicleId: string | null) {
  return useQuery({
    queryKey: ['driver-tracking', 'vehicle-requests', vehicleId],
    queryFn: () => driverTrackingApi.vehicleRequests(vehicleId!),
    enabled: Boolean(vehicleId),
    refetchInterval: 30_000,
  });
}

export function useUpdateVehicleDefaults() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; defaultDriverId?: string | null; keepsOvernight?: boolean }) =>
      driverTrackingApi.updateVehicleDefaults(v.id, {
        defaultDriverId: v.defaultDriverId,
        keepsOvernight: v.keepsOvernight,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success('vehicles.defaults.saved');
    },
    onError: appToast.fromError,
  });
}

export function useReleaseMyVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (location: DriverLocation | null = null) => driverTrackingApi.releaseMyVehicle(location),
    onSuccess: (data) => {
      qc.setQueryData(MY_VEHICLE_KEY, data);
      qc.invalidateQueries({ queryKey: ['driver-tracking'] });
      appToast.success('vehicles.mine.released');
    },
    onError: appToast.fromError,
  });
}

/** Backenddagi `placeKey` bilan bir xil — 0,0005° (~55 m) katak. */
const snap = (x: number) => Math.round(x * 2000) / 2000;
const placeKey = (lat: number, lng: number) => `${snap(lat).toFixed(4)},${snap(lng).toFixed(4)}`;
/** Yangi nuqta nomi serverda fonda so'raladi (soniyasiga bitta) — shu oraliqda qayta so'raymiz. */
const PLACE_PENDING_REFETCH_MS = 3_000;
const PLACE_PENDING_MAX_TRIES = 15;

/**
 * Joy nomlari — «Qatortol ko'chasi, Chilonzor-9, Chilonzor tumani». Qaytaradi: nuqta → nom
 * (yo'q bo'lsa `null`). Nom kelmaguncha joy shunchaki aytilmaydi.
 */
export function usePlaceNames(points: ({ lat: number; lng: number } | null | undefined)[]) {
  const unique = new Map<string, { lat: number; lng: number }>();
  for (const p of points) {
    if (!p) continue;
    const k = placeKey(p.lat, p.lng);
    if (!unique.has(k) && unique.size < 40) unique.set(k, { lat: snap(p.lat), lng: snap(p.lng) });
  }
  const keys = [...unique.keys()].sort();
  const query = useQuery({
    queryKey: ['driver-tracking', 'places', keys],
    queryFn: () => driverTrackingApi.placeNames([...unique.values()]),
    enabled: keys.length > 0,
    staleTime: 10 * 60_000,
    refetchInterval: (q) =>
      q.state.data?.pending && q.state.dataUpdateCount < PLACE_PENDING_MAX_TRIES ? PLACE_PENDING_REFETCH_MS : false,
  });
  const names = new Map<string, string | null>();
  for (const p of query.data?.places ?? []) names.set(placeKey(p.lat, p.lng), p.name);
  return (p: { lat: number; lng: number } | null | undefined) => (p ? (names.get(placeKey(p.lat, p.lng)) ?? null) : null);
}
