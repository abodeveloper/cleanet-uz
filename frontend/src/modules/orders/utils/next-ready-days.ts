import { addDaysYmd } from '@/lib/calendar-grid';
import { isPromiseDayOff, type PromiseRules } from './promise-preview';

/** Ertadan boshlab yaqin uchta ISH kuni — mijozga aytiladigan kunlar. */
export function nextReadyDays(today: string, rules?: PromiseRules | null, count = 3): string[] {
  const out: string[] = [];
  // 30 kun ichida ish kuni bo'lmasa (noto'g'ri sozlama) — borini qaytaradi.
  for (let n = 1; n <= 30 && out.length < count; n++) {
    const day = addDaysYmd(today, n);
    if (!isPromiseDayOff(day, rules)) out.push(day);
  }
  return out;
}
