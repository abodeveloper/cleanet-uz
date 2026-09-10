import { api } from '@/api';
import type {
  LossCaseDetail,
  LossCounts,
  LossListParams,
  LossListResponse,
  LossStaffOption,
  ReopenLossCaseInput,
  ResolveLossCaseInput,
} from '../types/losses.types';

export const lossesApi = {
  list: (params: LossListParams) =>
    api.get<LossListResponse>('/losses', { params }).then((r) => r.data),

  counts: () => api.get<LossCounts>('/losses/counts').then((r) => r.data),

  staffOptions: () =>
    api.get<LossStaffOption[]>('/losses/staff-options').then((r) => r.data),

  detail: (id: string) =>
    api.get<LossCaseDetail>(`/losses/${id}`).then((r) => r.data),

  resolve: (id: string, data: ResolveLossCaseInput) =>
    api.post<LossCaseDetail>(`/losses/${id}/resolve`, data).then((r) => r.data),

  reopen: (id: string, data: ReopenLossCaseInput) =>
    api.post<LossCaseDetail>(`/losses/${id}/reopen`, data).then((r) => r.data),
};
