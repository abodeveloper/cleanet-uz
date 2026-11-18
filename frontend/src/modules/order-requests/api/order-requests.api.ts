import { api } from '@/api';
import type {
  OrderRequest,
  OrderRequestCounts,
  OrderRequestOutcomeInput,
} from '../types/order-request.types';

export const orderRequestsApi = {
  counts: () =>
    api.get<OrderRequestCounts>('/order-requests/counts').then((r) => r.data),

  /** Odamning hamma murojaati — mijoz kartasi. */
  forCustomer: (customerId: string) =>
    api
      .get<OrderRequest[]>(`/order-requests/customer/${customerId}`)
      .then((r) => r.data),

  /** Manba bo'yicha soni — joriy bo'lim ichida (chiplar uchun). */
  sourceCounts: (view: string) =>
    api
      .get<Record<string, number>>('/order-requests/source-counts', {
        params: { view },
      })
      .then((r) => r.data),

  /** Bitta so'rov — buyurtma formasidagi ma'lumotnoma uchun. */
  get: (id: string) =>
    api.get<OrderRequest>(`/order-requests/${id}`).then((r) => r.data),

  /** «Hozir qo'ng'iroq qilyapman» — boshqa operatorlar ko'radi. */
  calling: (id: string) =>
    api.post<{ ok: true }>(`/order-requests/${id}/calling`).then((r) => r.data),
  /** Natijasiz yopildi — «qo'ng'iroq qilyapti» belgisini olish. */
  releaseCalling: (id: string) =>
    api.delete<{ ok: true }>(`/order-requests/${id}/calling`).then((r) => r.data),

  outcome: (id: string, data: OrderRequestOutcomeInput) =>
    api
      .post<{ ok: true; status: string }>(`/order-requests/${id}/outcome`, data)
      .then((r) => r.data),

  unblock: (id: string) =>
    api.patch<{ ok: true }>(`/order-requests/${id}/unblock`).then((r) => r.data),
};
