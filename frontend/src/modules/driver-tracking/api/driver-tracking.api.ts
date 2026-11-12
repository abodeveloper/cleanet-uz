import { api } from '@/api';
import type {
  DriverDayHistory,
  DriverMyMapResponse,
  DriverTrackStatus,
  DriversLiveResponse,
  NearestFreeDrivers,
  TrackPointInput,
  MyVehicleState,
  Vehicle,
  VehicleDayHistory,
  PlaceNamesResult,
  VehicleEngine,
  VehicleEngineCommandInput,
  VehicleInput,
  VehicleMonthReport,
  VehicleRules,
  VehicleZone,
  VehicleZoneInput,
  VehicleZones,
  VehicleTrackerSetup,
  OrderVisits,
  DriverArrivedResult,
  DriverLocation,
  MyVehiclePickResult,
  VehicleHandoverRequest,
} from '../types';

export const driverTrackingApi = {
  live: () => api.get<DriversLiveResponse>('/driver-tracking/live').then((r) => r.data),

  /** Haydovchi o‘z xaritası: mashina GPS + buyurtma nuqtalari. */
  myMap: () =>
    api.get<DriverMyMapResponse>('/driver-tracking/my-map').then((r) => r.data),

  /** Navbatdagi buyurtmaga eng yaqin bo'sh haydovchilar — yo'l bo'ylab. */
  nearestFree: (orderId: string) =>
    api.get<NearestFreeDrivers>(`/driver-tracking/pool/${orderId}/nearest`).then((r) => r.data),

  history: (userId: string, date: string) =>
    api
      .get<DriverDayHistory>(`/driver-tracking/${userId}/history`, { params: { date } })
      .then((r) => r.data),

  /** Haydovchi mashinasi trackerining hozirgi joyi — yangi va turgan bo'lsa, aks holda `null`. */
  vehiclePosition: () =>
    api
      .get<{ tracker: { lat: number; lng: number; at: string } | null }>(
        '/driver-tracking/me/vehicle-position',
      )
      .then((r) => r.data.tracker),

  /** Mobil: hozir joy yuborish kerakmi (qaror serverda). */
  status: () => api.get<DriverTrackStatus>('/driver-tracking/me').then((r) => r.data),

  /** Mobil: yig'ilgan nuqtalar. Server yo'lda bo'lmasa yozmaydi. */
  /** `source: 'web'` — brauzerdan (sahifa ochiq paytda); mobil ilova yubormaydi. */
  sendPoints: (points: TrackPointInput[], source?: 'web') =>
    api
      .post<{ track: boolean; saved: number }>('/driver-tracking/points', source ? { points, source } : { points })
      .then((r) => r.data),

  vehicles: () => api.get<Vehicle[]>('/vehicles').then((r) => r.data),

  /** Arxivdagi mashinalar (sotilgan, ishdan chiqqan). */
  archivedVehicles: () =>
    api.get<Vehicle[]>('/vehicles', { params: { archived: 1 } }).then((r) => r.data),

  /** O'chirish yo'q — arxiv: yo'l va haydovchilar tarixi qoladi. */
  archiveVehicle: (id: string) => api.post(`/vehicles/${id}/archive`).then((r) => r.data),

  restoreVehicle: (id: string) =>
    api.post<Vehicle>(`/vehicles/${id}/restore`).then((r) => r.data),

  vehicleReport: (month: string) =>
    api.get<VehicleMonthReport>('/vehicles/report', { params: { month } }).then((r) => r.data),

  vehicleRules: () => api.get<VehicleRules>('/vehicles/settings').then((r) => r.data),

  saveVehicleRules: (rules: VehicleRules) =>
    api.put<VehicleRules>('/vehicles/settings', rules).then((r) => r.data),

  /** Hududlar (geozona) — «Sex» sex nuqtasidan o'zi yaratiladi. */
  vehicleZones: () => api.get<VehicleZones>('/vehicles/zones').then((r) => r.data),

  saveVehicleZone: (id: string | null, input: VehicleZoneInput) =>
    (id
      ? api.patch<VehicleZone>(`/vehicles/zones/${id}`, input)
      : api.post<VehicleZone>('/vehicles/zones', input)
    ).then((r) => r.data),

  removeVehicleZone: (id: string) => api.delete(`/vehicles/zones/${id}`).then((r) => r.data),

  vehicleSetup: () => api.get<VehicleTrackerSetup>('/vehicles/setup').then((r) => r.data),

  saveVehicle: (id: string | null, input: VehicleInput) =>
    (id ? api.patch<Vehicle>(`/vehicles/${id}`, input) : api.post<Vehicle>('/vehicles', input)).then(
      (r) => r.data,
    ),

  /** Mashinani boshqa haydovchiga berish; `null` — hech kim haydamayapti. */
  /** Rahbar biriktiradi / bo'shatadi — sabab majburiy, yo'ldagi buyurtma — alohida rozilik. */
  assignVehicleDriver: (
    id: string,
    input: { driverId: string | null; reason: string; confirmRoadOrders?: boolean },
  ) => api.post(`/vehicles/${id}/driver`, input).then((r) => r.data),

  /** Doimiy haydovchi va «kechasi haydovchida qoladi». */
  updateVehicleDefaults: (id: string, input: { defaultDriverId?: string | null; keepsOvernight?: boolean }) =>
    api.patch(`/vehicles/${id}/defaults`, input).then((r) => r.data),

  /** Mashinaga ochiq so'rovlar (mashina sahifasi). */
  vehicleRequests: (id: string) =>
    api.get<VehicleHandoverRequest[]>(`/vehicles/${id}/requests`).then((r) => r.data),

  /** «Berdim» / «Rad etish». */
  decideVehicleRequest: (id: string, input: { approve: boolean; note?: string; confirmRoadOrders?: boolean }) =>
    api.post(`/vehicles/requests/${id}/decide`, input).then((r) => r.data),

  /** Dvigatelni bloklash / yoqish — tekshiruv serverda (sabab kodi bilan rad etadi). */
  vehicleEngineCommand: (id: string, input: VehicleEngineCommandInput) =>
    api.post<VehicleEngine>(`/vehicles/${id}/engine`, input).then((r) => r.data),

  /** Haydovchi: «Yetib keldim» — mijozga darhol xabar, joy dalil bo'lib yoziladi. */
  markArrived: (
    orderId: string,
    position?: { lat: number; lng: number; accuracy?: number | null } | null,
  ) =>
    api
      .post<DriverArrivedResult>(`/driver-tracking/orders/${orderId}/arrived`, {
        lat: position?.lat,
        lng: position?.lng,
        accuracy: position?.accuracy ?? undefined,
      })
      .then((r) => r.data),

  /** Buyurtma bo'yicha haydovchi tashrifi (yetib keldi, «oldim» paytidagi masofa). */
  orderVisits: (orderId: string) =>
    api.get<OrderVisits>(`/vehicles/visits/order/${orderId}`).then((r) => r.data),

  /** Haydovchi: hozirgi mashinam va savol berilsinmi. */
  myVehicle: () => api.get<MyVehicleState>('/vehicles/mine').then((r) => r.data),

  /**
   * Haydovchi: «Bugun shu mashinadaman»; `null` — mashinasiz. Band / begona /
   * uzoqda bo'lsa hech narsa o'zgarmaydi — `outcome.status = 'blocked'`.
   */
  pickMyVehicle: (vehicleId: string | null, location: DriverLocation | null) =>
    api
      .post<MyVehiclePickResult>('/vehicles/mine', { vehicleId, ...(location ?? {}) })
      .then((r) => r.data),

  /** Haydovchi: band yoki begona mashinaga so'rov. */
  requestMyVehicle: (vehicleId: string, location: DriverLocation | null, note: string | null) =>
    api
      .post<MyVehiclePickResult>('/vehicles/mine/request', {
        vehicleId,
        ...(location ?? {}),
        ...(note ? { note } : {}),
      })
      .then((r) => r.data),

  cancelVehicleRequest: (id: string) =>
    api.post<MyVehicleState>(`/vehicles/requests/${id}/cancel`).then((r) => r.data),

  /** Haydovchi: «Mashinani topshirdim» — joy topshirish izi uchun (bo'lmasa trackerdan). */
  releaseMyVehicle: (location: DriverLocation | null = null) =>
    api.post<MyVehicleState>('/vehicles/mine/release', location ?? {}).then((r) => r.data),


  /** Joy nomlari (qishloq, mahalla) — server keshidan, yo'g'i fonda so'raladi. */
  placeNames: (points: { lat: number; lng: number }[]) =>
    api.post<PlaceNamesResult>('/vehicles/places', { points }).then((r) => r.data),

  vehicleHistory: (id: string, date: string) =>
    api
      .get<VehicleDayHistory>(`/vehicles/${id}/history`, { params: { date } })
      .then((r) => r.data),
};
