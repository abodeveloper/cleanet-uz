/**
 * Kiruvchi qo'ng'iroq kartasi (2026-11-20, 2-bosqich) — sof qoidalar.
 * Server qo'ng'iroq bosqichini korxona kanaliga yuboradi (`kind: 'call'`),
 * kim ko'rishini EKRAN shu yerda hal qiladi: korxona kanalida haydovchi va
 * kassir ham bor.
 */
export type IncomingCallPhase = 'ringing' | 'answered' | 'ended';

export type IncomingCallEvent = {
  kind: 'call';
  callId: string;
  phase: IncomingCallPhase;
  status: string;
  operatorId: string | null;
};

const CALL_ROLES = new Set(['operator', 'manager', 'company_admin']);

/**
 * Karta ko'rinadimi:
 * - chalinayotganda — mijoz bilan ishlaydigan hamma (operator, menejer, rahbar);
 * - javob berilgach — faqat javob bergan xodim (u noma'lum bo'lsa — hamma);
 * - tugaganda — faqat gaplashgan xodim («Natijani yozing»); javobsiz
 *   qo'ng'iroq karta emas — u «Murojaatlar» ga o'zi tushadi.
 */
export function incomingCallVisible(
  event: IncomingCallEvent,
  me: { id: string; role: string } | null,
): boolean {
  if (!me || !CALL_ROLES.has(me.role)) return false;
  if (event.phase === 'ringing') return true;
  if (event.phase === 'answered') return !event.operatorId || event.operatorId === me.id;
  return event.status === 'answered' && event.operatorId === me.id;
}

/** Karta tugmasi — «Murojaatlar» → «Qo'ng'iroq keldi» (ochiq murojaat bo'lsa o'sha ochiladi). */
export function incomingCallActionHref(ctx: {
  phone: string;
  customer: { id: string } | null;
  openRequest: { id: string } | null;
}): string {
  // Har doim «Murojaatlar» → «Qo'ng'iroq keldi» (2026-11-21): bitta odam —
  // bitta murojaat. `auto` — tanlash kerak bo'lmasa oyna o'zi davom etadi.
  const p = new URLSearchParams({ call: ctx.phone, auto: '1' });
  return `/order-requests?${p.toString()}`;
}
