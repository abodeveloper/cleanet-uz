import { addDaysYmd } from '@/lib/calendar-grid';
import { fromDatetimeLocalValue, toDatetimeLocalValue } from '@/lib/format-date';

export type NewTimeDraft = { day: string; time: string };

/** Muddat umuman bo'lmagan buyurtmada — ish kuni oxiri. */
const DEFAULT_TIME = '18:00';

/**
 * Oynadagi boshlang'ich tanlov: eski muddatning soati, ertadan boshlab birinchi
 * MUMKIN bo'lgan kun. `earliest` — pastki chegara, shuning uchun undan faqat
 * ulgurmaydigan kunlarni o'tkazib yuborish uchun foydalaniladi: uning o'zini
 * tayyor vaqt qilib yozish mijozga bajarib bo'lmaydigan va'da berardi.
 */
export function newTimeDraft(deadlineAt: string | null, earliest: string | null, today: string): NewTimeDraft {
  const time = toDatetimeLocalValue(deadlineAt).slice(11, 16) || DEFAULT_TIME;
  let day = addDaysYmd(today, 1);
  for (let i = 0; i < 60 && earliest && fromDatetimeLocalValue(`${day}T${time}`)! < earliest; i += 1) {
    day = addDaysYmd(day, 1);
  }
  return { day, time };
}
