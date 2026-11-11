import { api } from '@/lib/api';
import type { OrderContract } from './types';

export const orderContractsApi = {
  get: (orderId: string) =>
    api.get<OrderContract>(`/orders/${orderId}/contract`).then((r) => r.data),
  add: (orderId: string, photo: Blob) => {
    const form = new FormData();
    form.append('photo', photo, 'contract.jpg');
    return api
      .post<OrderContract>(`/orders/${orderId}/contract`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  /** Rasm token bilan, blob bo'lib: imzo — shaxsiy hujjat, ochiq manzil yo'q. */
  photo: (orderId: string, photoId: string) =>
    api
      .get<Blob>(`/orders/${orderId}/contract/${photoId}`, { responseType: 'blob' })
      .then((r) => r.data),
  remove: (orderId: string, photoId: string) =>
    api.delete<OrderContract>(`/orders/${orderId}/contract/${photoId}`).then((r) => r.data),
  skip: (orderId: string, reason: string) =>
    api.post<OrderContract>(`/orders/${orderId}/contract/skip`, { reason }).then((r) => r.data),
};
