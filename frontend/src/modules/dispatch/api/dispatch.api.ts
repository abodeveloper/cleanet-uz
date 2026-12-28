import { api } from '@/api';
import type {
  DispatchLeg,
  DispatchPlanRow,
  DispatchRules,
  DriverDuty,
  DriverReturnReason,
  DriverSuggestions,
  MyTransfers,
} from '../types';

export const dispatchApi = {
  settings: () => api.get<DispatchRules>('/dispatch/settings').then((r) => r.data),

  saveSettings: (body: Partial<DispatchRules>) =>
    api.put<DispatchRules>('/dispatch/settings', body).then((r) => r.data),

  suggestions: (orderId: string, leg: DispatchLeg) =>
    api
      .get<DriverSuggestions>(`/dispatch/orders/${orderId}/suggestions`, { params: { leg } })
      .then((r) => r.data),

  plan: (orders: { id: string; leg: DispatchLeg }[]) =>
    api.post<DispatchPlanRow[]>('/dispatch/plan', { orders }).then((r) => r.data),

  myDuty: () => api.get<DriverDuty>('/dispatch/duty/me').then((r) => r.data),
  startDuty: (point?: { lat: number; lng: number } | null) =>
    api.post<DriverDuty>('/dispatch/duty/start', point ?? {}).then((r) => r.data),
  /** «Haydovchilarni chaqirish» — ish kunini boshlamaganlarga xabar. */
  callDrivers: () =>
    api.post<{ called: number }>('/dispatch/call-drivers').then((r) => r.data),
  endDuty: () => api.post<DriverDuty>('/dispatch/duty/end').then((r) => r.data),
  setLastOrders: (on: boolean) =>
    api.post<DriverDuty>('/dispatch/duty/last-orders', { on }).then((r) => r.data),

  rejectReturnRequest: (id: string, note?: string) =>
    api.post<{ rejected: boolean }>(`/dispatch/return-requests/${id}/reject`, { note }).then((r) => r.data),
  returnRequest: (orderId: string, body: { leg: DispatchLeg; reason: DriverReturnReason; note?: string }) =>
    api.post(`/dispatch/orders/${orderId}/return-request`, body).then((r) => r.data),

  myTransfers: () => api.get<MyTransfers>('/dispatch/transfers').then((r) => r.data),

  transferTargets: (orderId: string, leg: DispatchLeg) =>
    api
      .get<DriverSuggestions>(`/dispatch/orders/${orderId}/transfer-targets`, { params: { leg } })
      .then((r) => r.data),

  createTransfer: (orderId: string, body: { leg: DispatchLeg; toDriverId: string; note?: string }) =>
    api.post<{ id: string }>(`/dispatch/orders/${orderId}/transfer`, body).then((r) => r.data),

  acceptTransfer: (id: string) => api.post(`/dispatch/transfers/${id}/accept`).then((r) => r.data),
  rejectTransfer: (id: string) => api.post(`/dispatch/transfers/${id}/reject`).then((r) => r.data),
  cancelTransfer: (id: string) => api.post(`/dispatch/transfers/${id}/cancel`).then((r) => r.data),
};
