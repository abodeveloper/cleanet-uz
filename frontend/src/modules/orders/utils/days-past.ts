import { businessDayKey } from '@/lib/format-date';

/** Muddat necha KUN oldin edi (biznes kuni bo'yicha): kecha — 1. */
export function daysPast(iso: string, now: number = Date.now()): number {
  // Kun kaliti (`YYYY-MM-DD`) UTC yarim tuni bo‘lib o‘qiladi — farqi butun kun.
  const day = (ms: number) => Date.parse(businessDayKey(ms));
  return Math.max(0, Math.round((day(now) - day(Date.parse(iso))) / 86_400_000));
}
