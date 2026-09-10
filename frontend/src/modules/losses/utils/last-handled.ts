/**
 * Oxirgi jismoniy o'tish — ekranda HOLAT emas, AMAL.
 *
 * «Qadoqlandi» status nomi nima qilinganini aytmaydi; «Qadoqlash
 * javoniga qo‘ydi» izlashni boshlash uchun yetarli. Noma'lum kod uchun
 * `fallback` — status lug'ati bilan to'ldiriladi.
 */
const KNOWN_ACTIONS = [
  'pending',
  'in_transit',
  'pending_intake',
  'queued',
  'washing',
  'washed',
  'packaging',
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
] as const;

export type LastHandledAction = (typeof KNOWN_ACTIONS)[number] | 'fallback' | 'unknown';

export function lastHandledAction(status: string | null | undefined): LastHandledAction {
  if (!status) return 'unknown';
  return (KNOWN_ACTIONS as readonly string[]).includes(status)
    ? (status as LastHandledAction)
    : 'fallback';
}

export function lastHandledActionKey(status: string | null | undefined): string {
  const action = lastHandledAction(status);
  return `losses.trace.action.${action}`;
}
