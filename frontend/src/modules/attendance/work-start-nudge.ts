import type { AttendanceMe } from './types';

/**
 * «Ish boshlandi» signali — davomat eslatmasi uchun.
 *
 * Davomat ishni TO'SMAYDI (docs/agents/attendance/rules.md), lekin belgilamasdan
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

// ── Oynalar navbati ─────────────────────────────────────────────────
// Bir ish boshlanishida bir nechta savol bo'lishi mumkin (davomat va
// haydovchidan «qaysi mashinadasiz?»). Ikkalasi bir vaqtda ochilsa ustma-ust
// chiqardi — shuning uchun BIRIN-KETIN: band oyna `holdWorkNudge` qiladi,
// yopilganda `releaseWorkNudge`; keyingisi `whenWorkNudgeIdle` bilan kutadi.

let nudgeHolds = 0;
const idleWaiters: Listener[] = [];

export function holdWorkNudge(): void {
  nudgeHolds += 1;
}

export function releaseWorkNudge(): void {
  nudgeHolds = Math.max(0, nudgeHolds - 1);
  if (nudgeHolds > 0) return;
  for (const waiter of idleWaiters.splice(0)) waiter();
}

export function whenWorkNudgeIdle(run: Listener): void {
  if (nudgeHolds === 0) run();
  else idleWaiters.push(run);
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

// ── To'siq: «kelmasdan ish boshlab bo'lmaydi» (korxona sozlamasi) ─────────

/** Server rad javobining kodi (`CHECK_IN_REQUIRED_CODE` backendda). */
export const CHECK_IN_REQUIRED_CODE = 'ATTENDANCE_CHECK_IN_REQUIRED';
export type CheckInBlockReason = 'not_checked_in' | 'checked_out';

type BlockListener = (reason: CheckInBlockReason) => void;
const blockListeners = new Set<BlockListener>();

/** Server ishni rad etdi — belgilash oynasi ochilsin (xato toast'i o'rniga). */
export function announceCheckInRequired(reason: CheckInBlockReason): void {
  for (const listener of blockListeners) listener(reason);
}

export function onCheckInRequired(listener: BlockListener): () => void {
  blockListeners.add(listener);
  return () => {
    blockListeners.delete(listener);
  };
}

/**
 * Xato oynada allaqachon tushuntirilgan — toast takrorlamasin. Faqat oyna
 * tinglayotgan bo'lsa (`blockListeners`), aks holda xabar yo'qolib ketardi.
 */
export function isHandledByDialog(error: unknown): boolean {
  return (
    blockListeners.size > 0 &&
    error instanceof Error &&
    (error as Error & { code?: string }).code === CHECK_IN_REQUIRED_CODE
  );
}
