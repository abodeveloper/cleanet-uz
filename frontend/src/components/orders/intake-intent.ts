/** Qabul niyati va mahsulot bosqichi — sof mantiq (komponentsiz). */
export type IntakeIntent =
  | 'pickup'
  | 'rework'
  | 'storage'
  | 'reschedule'
  | 'customer'
  | 'unknown';

/** Qabul sababi + haydovchi taqdiridan yagona "niyat"ni aniqlaydi. */
export function resolveIntakeIntent(
  reason?: string | null,
  disposition?: string | null,
  opts?: { status?: string | null; pickupMode?: string | null },
): IntakeIntent | null {
  if (
    opts?.status === 'pending' &&
    opts?.pickupMode === 'customer'
  ) {
    return 'customer';
  }
  if (reason === 'pickup') return 'pickup';
  if (reason === 'rework') return 'rework';
  if (reason === 'not_accepted') {
    if (disposition === 'storage') return 'storage';
    if (disposition === 'rewash') return 'rework';
    if (disposition === 'reschedule') return 'reschedule';
    return 'unknown';
  }
  return null;
}
