import { api } from '@/api';
import type {
  DriverDayHistory,
  DriverTrackStatus,
  DriversLiveResponse,
  TrackPointInput,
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
};
