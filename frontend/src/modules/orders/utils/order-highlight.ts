/** Buyurtma kartasi/qatori ajratuvchi ohang — bekor qizil, tezkor sariq. */
export type OrderHighlightTone = 'default' | 'warning' | 'destructive';

/** Bekor qilingan tezkor buyurtmada qizil ustunlik oladi. */
export function resolveOrderHighlightTone(options: {
  priority?: string | null;
  status?: string | null;
}): OrderHighlightTone {
  if (options.status === 'cancelled') return 'destructive';
  if (options.priority === 'express') return 'warning';
  return 'default';
}
