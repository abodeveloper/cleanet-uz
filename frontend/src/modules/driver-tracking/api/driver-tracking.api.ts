import { api } from '@/api';
import type {
  DriverDayHistory,
  DriverTrackStatus,
  DriversLiveResponse,
  TrackPointInput,
  MyVehicleState,
  Vehicle,
  VehicleDayHistory,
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
} from '../types';

export const driverTrackingApi = {
  live: () => api.get<DriversLiveResponse>('/driver-tracking/live').then((r) => r.data),

  history: (userId: string, date: string) =>
    api
      .get<DriverDayHistory>(`/driver-tracking/${userId}/history`, { params: { date } })
      .then((r) => r.data),

  /** Mobil: hozir joy yuborish kerakmi (qaror serverda). */
  status: () => api.get<DriverTrackStatus>('/driver-tracking/me').then((r) => r.data),

  /** Mobil: yig'ilgan nuqtalar. Server yo'lda bo'lmasa yozmaydi. */
  sendPoints: (points: TrackPointInput[]) =>
    api
      .post<{ track: boolean; saved: number }>('/driver-tracking/points', { points })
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
  assignVehicleDriver: (id: string, driverId: string | null) =>
    api.post<Vehicle>(`/vehicles/${id}/driver`, { driverId }).then((r) => r.data),

  /** Dvigatelni bloklash / yoqish — tekshiruv serverda (sabab kodi bilan rad etadi). */
  vehicleEngineCommand: (id: string, input: VehicleEngineCommandInput) =>
    api.post<VehicleEngine>(`/vehicles/${id}/engine`, input).then((r) => r.data),

  /** Buyurtma bo'yicha haydovchi tashrifi (yetib keldi, «oldim» paytidagi masofa). */
  orderVisits: (orderId: string) =>
    api.get<OrderVisits>(`/vehicles/visits/order/${orderId}`).then((r) => r.data),

  /** Haydovchi: hozirgi mashinam va savol berilsinmi. */
  myVehicle: () => api.get<MyVehicleState>('/vehicles/mine').then((r) => r.data),

  /** Haydovchi: «Bugun shu mashinadaman»; `null` — mashinasiz. */
  pickMyVehicle: (vehicleId: string | null) =>
    api.post<MyVehicleState>('/vehicles/mine', { vehicleId }).then((r) => r.data),

  /** Haydovchi: «Mashinani topshirdim». */
  releaseMyVehicle: () =>
    api.post<MyVehicleState>('/vehicles/mine/release').then((r) => r.data),


  vehicleHistory: (id: string, date: string) =>
    api
      .get<VehicleDayHistory>(`/vehicles/${id}/history`, { params: { date } })
      .then((r) => r.data),
};
