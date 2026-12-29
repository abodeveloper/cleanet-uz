import { api } from '@/api';
import type { FaultDecision, FaultKind, MyBreakdown } from '../breakdown.types';

const URL = '/dispatch/breakdowns';

export const breakdownApi = {
  mine: () => api.get<MyBreakdown>(`${URL}/me`).then((r) => r.data),
  report: (body: { kind: FaultKind; note?: string; lat?: number; lng?: number }) =>
    api.post<MyBreakdown>(URL, body).then((r) => r.data),
  start: (faultId: string) => api.post<MyBreakdown>(`${URL}/${faultId}/start`).then((r) => r.data),
  take: (faultId: string, orderIds: string[]) =>
    api
      .post<MyBreakdown & { taken: number; items: number }>(`${URL}/${faultId}/take`, { orderIds })
      .then((r) => r.data),
  fixedByDriver: (faultId: string) =>
    api.post(`${URL}/${faultId}/fixed-by-driver`).then((r) => r.data),
  assignCargo: (faultId: string, toDriverId: string) =>
    api.post<{ count: number }>(`${URL}/${faultId}/cargo`, { toDriverId }).then((r) => r.data),
  closeDesk: (faultId: string) => api.post(`${URL}/${faultId}/desk-closed`).then((r) => r.data),
  decide: (faultId: string, decision: FaultDecision) =>
    api.post(`${URL}/${faultId}/decision`, { decision }).then((r) => r.data),
  fixed: (faultId: string) => api.post(`${URL}/${faultId}/fixed`).then((r) => r.data),
};
