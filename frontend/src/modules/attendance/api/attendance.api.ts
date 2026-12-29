import { api } from '@/api';
import type {
  AttendanceDirection,
  AttendanceEvent,
  AttendanceKiosk,
  AttendanceKioskPairing,
  AttendanceLeaveList,
  AttendanceLeavePreview,
  AttendanceMarkResult,
  AttendanceMe,
  AttendanceRecord,
  AttendanceRules,
  AttendanceSettings,
  AttendanceTimesheet,
  AttendanceTimesheetRow,
  AttendanceToday,
  AttendanceStaffInfo,
  AttendanceUserSchedule,
  SaveLeaveInput,
  UpsertAttendanceRecordInput,
} from '../types';

export interface AttendanceChallenge {
  id: string;
  action: 'turn_left' | 'turn_right';
  expiresAt: string;
}

export const attendanceApi = {
  me: () => api.get<AttendanceMe>('/attendance/me').then((r) => r.data),

  myHistory: (from: string, to: string) =>
    api
      .get<AttendanceTimesheetRow | null>('/attendance/me/history', {
        params: { from, to },
      })
      .then((r) => r.data),

  /** Joy shu yerda ham yuboriladi — mos kelmasa server darrov rad etadi. */
  challenge: (geo?: { lat: number; lng: number; accuracy: number } | null) =>
    api
      .post<AttendanceChallenge>('/attendance/me/challenge', geo ?? {})
      .then((r) => r.data),

  /** `form`: challengeId, direction, front, action, (lat, lng, accuracy). */
  check: (form: FormData) =>
    api.post<AttendanceMarkResult>('/attendance/me/check', form).then((r) => r.data),

  today: (date?: string) =>
    api
      .get<AttendanceToday>('/attendance/today', { params: date ? { date } : {} })
      .then((r) => r.data),

  timesheet: (from: string, to: string) =>
    api
      .get<AttendanceTimesheet>('/attendance/timesheet', { params: { from, to } })
      .then((r) => r.data),

  upsertRecord: (input: UpsertAttendanceRecordInput) =>
    api
      .put<{ removed: boolean; record?: AttendanceRecord }>('/attendance/records', input)
      .then((r) => r.data),

  review: (id: string, decision: 'approve' | 'reject') =>
    api
      .post<AttendanceRecord>(`/attendance/records/${id}/review`, { decision })
      .then((r) => r.data),

  /** Belgilash paytidagi surat — faqat rahbar va menejer. */
  photo: (photoId: string) =>
    api
      .get<Blob>(`/attendance/photos/${photoId}`, { responseType: 'blob' })
      .then((r) => r.data),

  /** O'z kunim tarixi (suratlarsiz). */
  myDayHistory: (date: string) =>
    api
      .get<AttendanceEvent[]>('/attendance/me/day-history', { params: { date } })
      .then((r) => r.data),

  /** Bir xodimning bir kuni — hamma o'zgarish, eskisidan yangisiga. */
  history: (userId: string, date: string) =>
    api
      .get<AttendanceEvent[]>('/attendance/history', { params: { userId, date } })
      .then((r) => r.data),

  staffOne: (userId: string) =>
    api.get<AttendanceStaffInfo>(`/attendance/staff/${userId}`).then((r) => r.data),

  leaves: (userId: string) =>
    api
      .get<AttendanceLeaveList>('/attendance/leaves', { params: { userId } })
      .then((r) => r.data),

  leavePreview: (input: { userId: string; from: string; to: string; leaveId?: string }) =>
    api
      .post<AttendanceLeavePreview>('/attendance/leaves/preview', input)
      .then((r) => r.data),

  saveLeave: ({ id, userId, ...body }: SaveLeaveInput) =>
    (id
      ? api.put<AttendanceLeaveList>(`/attendance/leaves/${id}`, body)
      : api.post<AttendanceLeaveList>('/attendance/leaves', { userId, ...body })
    ).then((r) => r.data),

  cancelLeave: (id: string) =>
    api.delete<AttendanceLeaveList>(`/attendance/leaves/${id}`).then((r) => r.data),

  setSchedule: (userId: string, schedule: AttendanceUserSchedule | null) =>
    api
      .put(`/attendance/staff/${userId}/schedule`, { schedule })
      .then((r) => r.data),

  settings: () =>
    api.get<AttendanceSettings>('/attendance/settings').then((r) => r.data),

  updateSettings: (input: { enabled?: boolean; rules?: AttendanceRules }) =>
    api.put<AttendanceSettings>('/attendance/settings', input).then((r) => r.data),

  /** Sex nuqtasi (rahbar va menejer) — belgilash joyini xaritada ko'rish uchun. */
  workshop: () =>
    api
      .get<{ location: { lat: number; lng: number; radius: number } | null }>(
        '/attendance/workshop',
      )
      .then((r) => r.data),

  kiosks: () =>
    api.get<AttendanceKiosk[]>('/attendance/kiosks').then((r) => r.data),

  createKiosk: (name: string) =>
    api
      .post<AttendanceKioskPairing>('/attendance/kiosks', { name })
      .then((r) => r.data),

  /** Hali ulanmagan qurilmaga yangi kod (eskisi ishlamay qoladi). */
  renewKioskPairing: (id: string) =>
    api
      .post<AttendanceKioskPairing>(`/attendance/kiosks/${id}/pairing`)
      .then((r) => r.data),

  revokeKiosk: (id: string) =>
    api.delete(`/attendance/kiosks/${id}`).then((r) => r.data),
};

export type { AttendanceDirection };
