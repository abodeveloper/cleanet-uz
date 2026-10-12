import type { AttendanceTone } from '@/modules/attendance';

export const ATTENDANCE_TONE_CLASS: Record<AttendanceTone, string> = {
  ok: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
  warn: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400',
  bad: 'bg-destructive/10 text-destructive',
  muted: 'bg-muted text-muted-foreground',
};

/** Tabel katagidagi nuqta — chip bilan bir xil ohang. */
export const ATTENDANCE_DOT_CLASS: Record<AttendanceTone, string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  bad: 'bg-destructive',
  muted: 'bg-muted-foreground/25',
};
