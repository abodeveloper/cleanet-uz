/** Qabul niyati va mahsulot bosqichi — sof mantiq (komponentsiz). */
export type IntakeIntent = 'pickup' | 'rework' | 'storage' | 'reschedule' | 'unknown';

/** Qabul sababi + haydovchi taqdiridan yagona "niyat"ni aniqlaydi. */
export function resolveIntakeIntent(
  reason?: string | null,
  disposition?: string | null,
): IntakeIntent | null {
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

/**
 * `pending_intake` — mahsulot bosqichi emas, eshikdagi qabul shlyuzi.
 * Holat ustunida ko'rsatiladigan asl (mahsulot) bosqichni qaytaradi.
 *
 * - pickup → hali yuvilmagan → queued
 * - storage / reschedule / unknown → allaqachon tayyor → packaged
 * - rework → qayta yuvishga qaytadi → queued
 */
export function resolveProductStatus(
  status: string,
  reason?: string | null,
  disposition?: string | null,
): string {
  if (status !== 'pending_intake') return status;
  const intent = resolveIntakeIntent(reason, disposition);
  if (intent === 'pickup' || intent === 'rework') return 'queued';
  return 'packaged';
}
