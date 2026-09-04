/** Buyurtma kartasi/qatori ajratuvchi ohang — bekor qizil, shoshilinch qizil, tezkor sariq. */
export type OrderHighlightTone = 'default' | 'warning' | 'critical' | 'destructive';

/**
 * Bekor qilingan buyurtmada qizil ustunlik; shoshilinch ham qizil chekka.
 * Shoshilinch turdan mustaqil — tezkor buyurtma ham shoshilinch bo'lishi
 * mumkin va bunda qizil (kuchliroq belgi) g'olib chiqadi.
 */
export function resolveOrderHighlightTone(options: {
  orderType?: string | null;
  isUrgent?: boolean | null;
  status?: string | null;
}): OrderHighlightTone {
  if (options.status === 'cancelled') return 'destructive';
  if (options.isUrgent) return 'critical';
  if (options.orderType === 'express') return 'warning';
  return 'default';
}
