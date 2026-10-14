import type { AttendanceMe } from './types';

/**
 * «Ish boshlandi» signali — davomat eslatmasi uchun.
 *
 * Davomat ishni TO'SMAYDI (CLAUDE.md → «Davomat»), lekin belgilamasdan
 * ishlash oqibatsiz qolsa bir-ikki haftada hech kim belgilamay qo'yadi.
 * Shuning uchun xodim ISH BOSHLAGAN zahoti (yuvish, qadoqlash, buyurtmani
 * olish, joyida ish) — hali kelgani belgilanmagan bo'lsa — o'sha yerning
 * o'zida bir marta so'raladi. Ish allaqachon bajarilgan: so'rov uni
 * kechiktirmaydi va bekor qilmaydi, faqat belgilashni unutishga yo'l
 * qo'ymaydi.
 *
 * Signal UMUMIY api qatlamidan (`orders.api.ts`) yuboriladi, shuning uchun
 * har ekranga alohida ulash shart emas. Fayl UI import qilmaydi — mobil
 * ham shu qatlamni ishlatadi.
 */

type Listener = () => void;
const listeners = new Set<Listener>();

/** Ish boshlandi — tinglovchilarga xabar (tinglovchi bo'lmasa hech narsa). */
export function announceWorkStarted(): void {
  for (const listener of listeners) listener();
}

export function onWorkStarted(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** «Keyinroq» bosilgandan keyin qancha vaqt qayta so'ralmaydi. */
export const WORK_NUDGE_SNOOZE_MS = 60 * 60_000;

/**
 * So'rash kerakmi: xodimdan davomat so'raladi, bugun hali kelgani
 * yozilmagan (rahbar sabab qo'ymagan) va yaqinda «Keyinroq» demagan.
 * Ish vaqti oynasiga QARAMAYDI — ish haqiqatan boshlangan.
 */
export function shouldNudgeWorkStart(
  me: AttendanceMe | undefined,
  lastNudgedAt: number | null,
  now: number,
): boolean {
  if (!me?.tracked) return false;
  if (me.next !== 'in') return false;
  const day = me.day;
  if (day.record?.checkInAt || day.record?.absenceKind) return false;
  if (day.state !== 'not_yet' && day.state !== 'absent') return false;
  return lastNudgedAt === null || now - lastNudgedAt >= WORK_NUDGE_SNOOZE_MS;
}
