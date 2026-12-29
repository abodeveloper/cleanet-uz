import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { attendanceApi } from '../api/attendance.api';
import type {
  AttendanceRules,
  AttendanceUserSchedule,
  SaveLeaveInput,
  UpsertAttendanceRecordInput,
} from '../types';

/** Kalitlar shu modulda: web va mobil `@/api` ni har xil bog'laydi. */
export const attendanceKeys = {
  all: ['attendance'] as const,
  me: ['attendance', 'me'] as const,
  myHistory: (from: string, to: string) =>
    ['attendance', 'me', 'history', from, to] as const,
  today: (date?: string) => ['attendance', 'today', date ?? 'today'] as const,
  timesheet: (from: string, to: string) =>
    ['attendance', 'timesheet', from, to] as const,
  history: (userId: string, date: string) => ['attendance', 'history', userId, date] as const,
  settings: ['attendance', 'settings'] as const,
  staffOne: (userId: string) => ['attendance', 'staff', userId] as const,
  kiosks: ['attendance', 'kiosks'] as const,
  leaves: (userId: string) => ['attendance', 'leaves', userId] as const,
  workshop: ['attendance', 'workshop'] as const,
};

export function useAttendanceMe(enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.me,
    queryFn: attendanceApi.me,
    enabled,
    // «Hali kelmagan» → «kelmagan» chegarasi vaqt o'tishi bilan o'zgaradi.
    refetchInterval: 5 * 60_000,
  });
}

export function useMyAttendanceHistory(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.myHistory(from, to),
    queryFn: () => attendanceApi.myHistory(from, to),
    enabled,
  });
}

export function useAttendanceToday(date: string | undefined, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.today(date),
    queryFn: () => attendanceApi.today(date),
    enabled,
    refetchInterval: 60_000,
  });
}

export function useAttendanceTimesheet(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.timesheet(from, to),
    queryFn: () => attendanceApi.timesheet(from, to),
    enabled,
  });
}

export function useAttendanceHistory(userId: string, date: string, enabled: boolean) {
  return useQuery({
    queryKey: attendanceKeys.history(userId, date),
    queryFn: () => attendanceApi.history(userId, date),
    enabled,
  });
}

export function useMyAttendanceDayHistory(date: string, enabled: boolean) {
  return useQuery({
    queryKey: ['attendance', 'me', 'day-history', date] as const,
    queryFn: () => attendanceApi.myDayHistory(date),
    enabled,
  });
}

export function useAttendanceStaff(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.staffOne(userId ?? ''),
    queryFn: () => attendanceApi.staffOne(userId!),
    enabled: enabled && Boolean(userId),
  });
}

export function useAttendanceSettings(enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.settings,
    queryFn: attendanceApi.settings,
    enabled,
  });
}

export function useAttendanceKiosks(enabled = true, pollMs?: number) {
  return useQuery({
    queryKey: attendanceKeys.kiosks,
    queryFn: attendanceApi.kiosks,
    enabled,
    // Ulash kodi ko'rsatilganda — planshet ulanganini o'zi ko'rsin.
    refetchInterval: pollMs,
  });
}

/** Davomatga tegadigan har amal butun modul keshini yangilaydi. */
function useAttendanceMutation<TVars, TData>(fn: (vars: TVars) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      // «Ishga keldim» haydovchi ish kunini ham ochadi — vazifalar sahifasi
      // eski «boshlanmagan» holatida qolib ketmasin.
      queryClient.invalidateQueries({ queryKey: [...queryKeys.orders.all, 'driver-duty'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
    },
  });
}

export const useAttendanceChallenge = () =>
  useMutation({
    mutationFn: (geo?: { lat: number; lng: number; accuracy: number } | null) =>
      attendanceApi.challenge(geo),
  });

export const useAttendanceCheck = () =>
  useAttendanceMutation((form: FormData) => attendanceApi.check(form));

export const useUpsertAttendanceRecord = () =>
  useAttendanceMutation((input: UpsertAttendanceRecordInput) =>
    attendanceApi.upsertRecord(input),
  );

export function useAttendanceLeaves(userId: string) {
  return useQuery({
    queryKey: attendanceKeys.leaves(userId),
    queryFn: () => attendanceApi.leaves(userId),
  });
}

/** Oynadagi natija: kun va haq o'zgargan sari serverdan qayta so'raladi. */
export function useLeavePreview(
  input: { userId: string; from: string; to: string; leaveId?: string } | null,
) {
  return useQuery({
    queryKey: ['attendance', 'leave-preview', input] as const,
    queryFn: () => attendanceApi.leavePreview(input!),
    enabled: input !== null,
    placeholderData: (prev) => prev,
    retry: false,
  });
}

/** Ta'til ish haqini ham o'zgartiradi — hisob va kunlar keshi yangilansin. */
function useLeaveMutation<TVars, TData>(fn: (vars: TVars) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
    },
  });
}

export const useSaveLeave = () =>
  useLeaveMutation((input: SaveLeaveInput) => attendanceApi.saveLeave(input));

export const useCancelLeave = () =>
  useLeaveMutation((id: string) => attendanceApi.cancelLeave(id));

export const useReviewAttendance = () =>
  useAttendanceMutation((v: { id: string; decision: 'approve' | 'reject' }) =>
    attendanceApi.review(v.id, v.decision),
  );

export const useSetAttendanceSchedule = () =>
  useAttendanceMutation(
    (v: { userId: string; schedule: AttendanceUserSchedule | null }) =>
      attendanceApi.setSchedule(v.userId, v.schedule),
  );

/**
 * Sex joyi korxonaning umumiy nuqtasi ham (aloqa kartasi, mijozlar xaritasi):
 * shu yerda o'zgarsa ular ham yangilanadi. Kalitlar xom — `@/api` web va
 * mobilda har xil bog'lanadi.
 */
export const useUpdateAttendanceSettings = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { enabled?: boolean; rules?: AttendanceRules }) =>
      attendanceApi.updateSettings(v),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      queryClient.invalidateQueries({ queryKey: ['auth', 'company'] });
      queryClient.invalidateQueries({ queryKey: ['customers', 'map'] });
      // Ish kunlari va bayramlar — tayyor bo'lish muddati kalendari ham.
      queryClient.invalidateQueries({ queryKey: ['orders', 'form-data'] });
    },
  });
};

export const useCreateAttendanceKiosk = () =>
  useAttendanceMutation((name: string) => attendanceApi.createKiosk(name));

export const useRenewAttendanceKioskPairing = () =>
  useAttendanceMutation((id: string) => attendanceApi.renewKioskPairing(id));

export const useRevokeAttendanceKiosk = () =>
  useAttendanceMutation((id: string) => attendanceApi.revokeKiosk(id));

/** Sex nuqtasi — xaritadagi oyna ochilganda so'raladi. */
export const useAttendanceWorkshop = () =>
  useQuery({
    queryKey: attendanceKeys.workshop,
    queryFn: attendanceApi.workshop,
    staleTime: 5 * 60_000,
  });
