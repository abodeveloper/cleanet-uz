import { api } from '@/api';
import type {
  OrderRequestCounts,
  OrderRequestListResponse,
  OrderRequestView,
} from '../types/order-request.types';

export const orderRequestsApi = {
  list: (params: { view: OrderRequestView; page?: number; limit?: number }) =>
    api
      .get<OrderRequestListResponse>('/order-requests', { params })
      .then((r) => r.data),

  counts: () =>
    api.get<OrderRequestCounts>('/order-requests/counts').then((r) => r.data),

  reject: (id: string, reason: string) =>
    api
      .patch<{ ok: true }>(`/order-requests/${id}/reject`, { reason })
      .then((r) => r.data),
};
