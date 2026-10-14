import { api } from '@/api';
import type { ReadinessResponse } from './types';

// Faqat O'QISH: band «ko'rib chiqdim» tugmasi bilan emas, sozlama haqiqatan
// saqlanganda yopiladi (server belgini saqlash yo'lida o'zi qo'yadi).
export const readinessApi = {
  // Javob SHAKLI tekshiriladi: proksi noto'g'ri sozlansa HTML (index.html)
  // qaytadi va karta `done === total` (undefined === undefined) deb
  // indamay yo'qolardi — xato bo'lib ko'rinsin.
  get: () =>
    api.get<ReadinessResponse>('/readiness').then((r) => {
      if (!r.data || !Array.isArray(r.data.items)) {
        throw new Error('READINESS_BAD_RESPONSE');
      }
      return r.data;
    }),
};
