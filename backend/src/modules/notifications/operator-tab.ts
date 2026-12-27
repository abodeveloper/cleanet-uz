import { watchLevelForType } from './notification-levels';
import type { RoutedNotification } from './notification.types';

/**
 * Operatorning qo'ng'iroqchasi ikki yorliq: «Menga tegishli» va «Umumiy»
 * (egasi, 2026-12-27). Ilgari 50 ta o'qilmagan xabarning hammasi logistika va
 * tsex haqida edi, o'z mijozi haqidagisi ular orasida ko'rinmasdi.
 *
 * Menga tegishli — ishni o'zi qiladigan xabarlar va O'ZI ochgan buyurtmadagi
 * muammo. Umumiy — hamma operatorga bir xil ketgan kuzatuv nusxasi.
 */

/** Buyurtmani kim ochgan: shu operator, boshqa operator yoki operator emas. */
export type OrderOpener = 'me' | 'other' | 'none';

/** «Muddati o'tdi» har kuni ro'yxat bo'lib keladi; o'ziniki — ertalabki xulosada. */
const ALWAYS_SHARED = new Set(['promise_deadline_overdue']);

/** Muammo aynan bitta buyurtmada — kim ochganiga qaraladi. */
export function asksForOpener(
  routed: Pick<RoutedNotification, 'watch' | 'shared' | 'type' | 'data'>,
): routed is RoutedNotification & { data: { orderId: string } } {
  return (
    !!routed.watch &&
    !routed.shared &&
    !ALWAYS_SHARED.has(routed.type) &&
    watchLevelForType(routed.type) === 'problem' &&
    typeof routed.data?.orderId === 'string'
  );
}

/**
 * Operatorning «Umumiy» yorlig'iga tushadimi. Operator ochmagan buyurtma
 * (rahbar, bot) muammosi hamma operatorga tegishli bo'lib qoladi — aks holda
 * uni hech kim o'ziniki deb ko'rmasdi.
 */
export function sharedForOperator(
  routed: Pick<RoutedNotification, 'watch' | 'shared' | 'mine' | 'type' | 'data'>,
  opener: OrderOpener | null,
): boolean {
  if (routed.shared) return true;
  // Ro'yxat — bitta buyurtmasi yo'q, kimniki ekanini tuzgan tomon aytadi.
  if (routed.mine !== undefined) return !routed.mine;
  if (!routed.watch) return false;
  if (!asksForOpener(routed)) return true;
  return opener === 'other' || opener === null;
}
