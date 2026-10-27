import type { DriverTask } from '../types/order.types';

/**
 * Haydovchi mijoz manzili bilan ishlaganda QAYSI QADAMDA — web va mobil
 * kartasi shu bitta qoidani o'qiydi (Tookan/Onfleet naqshi):
 *
 * - `en_route` — «Yo'lga chiqdim» bosilgan, mijozga hali yetib kelmagan.
 *   Kartada faqat yo'l (navigatsiya, mijozgacha) va BITTA asosiy tugma —
 *   «Yetib keldim». Buyum formasi, to'lov, «Tezkorga o'tkazish» yo'q: ular
 *   mijoz eshigidagi ish. Ilgari forma «Yo'ldaman» bosilishi bilan chiqardi
 *   va «Yetib keldim» yon tugmalar orasida yo'qolib ketardi.
 * - `at_customer` — yetib keldi (tugma yoki joydan avtomatik, `arrivedAt`):
 *   eshikdagi ishlar ochiladi.
 * - `other` — bu ikki holatdan tashqari (navbat, mashinada, yakunlangan).
 *
 * Olib ketishda buyum allaqachon yozilgan bo'lsa ham «yetib kelgan» —
 * yangilanishdan oldin boshlangan ish yarim yo'lda to'xtab qolmasin.
 */
export type DriverStopState = 'en_route' | 'at_customer' | 'other';

export function driverStopState(
  task: Pick<DriverTask, 'status' | 'arrivedAt' | 'returnHandedAt'> & {
    items?: unknown[] | null;
  },
  phase: 'pickup' | 'delivery',
  stage: string | undefined,
): DriverStopState {
  if (stage !== 'en_route') return 'other';
  if (phase === 'pickup') {
    if (task.status !== 'in_transit') return 'other';
    return task.arrivedAt || (task.items?.length ?? 0) > 0
      ? 'at_customer'
      : 'en_route';
  }
  if (task.status !== 'out_for_delivery' || task.returnHandedAt) return 'other';
  return task.arrivedAt ? 'at_customer' : 'en_route';
}
