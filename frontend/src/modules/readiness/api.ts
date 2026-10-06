import { api } from '@/api';
import type { ReadinessResponse } from './types';

// Faqat O'QISH: band «ko'rib chiqdim» tugmasi bilan emas, sozlama haqiqatan
// saqlanganda yopiladi (server belgini saqlash yo'lida o'zi qo'yadi).
export const readinessApi = {
  get: () => api.get<ReadinessResponse>('/readiness').then((r) => r.data),
};
