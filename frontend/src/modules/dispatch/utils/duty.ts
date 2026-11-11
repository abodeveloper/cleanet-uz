import type { DriverDuty } from '../types';

/** Haydovchi bugungi ish kunini ochganmi (tugagan emas). */
export function isDutyActive(
  duty:
    | (Pick<DriverDuty, 'startedAt' | 'endedAt'> & Partial<Pick<DriverDuty, 'offHoursWork'>>)
    | null
    | undefined,
): boolean {
  // Biriktirilgan vaqtdan tashqari ish tugmalarni yashirmasin: yo'lga chiqish
  // ish kunini serverda o'zi ochadi.
  if (duty?.offHoursWork) return true;
  return !!duty?.startedAt && !duty.endedAt;
}
