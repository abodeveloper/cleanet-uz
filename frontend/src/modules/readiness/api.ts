import { api } from '@/api';
import type { ReadinessKey, ReadinessResponse } from './types';

export const readinessApi = {
  get: () => api.get<ReadinessResponse>('/readiness').then((r) => r.data),

  review: (key: ReadinessKey, reviewed: boolean) =>
    api
      .post<ReadinessResponse>('/readiness/review', { key, reviewed })
      .then((r) => r.data),
};
