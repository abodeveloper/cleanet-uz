import { isDispatchMissingStatus } from './dispatch-missing';

/**
 * BUYURTMADAN CHIQIB KETGAN buyum — backenddagi `TERMINAL_ITEM_STATUSES`
 * ning web/mobil oynasi.
 *
 * Bunday buyum hisobga kirmaydi, buyurtmaning yopilishini to'smaydi va
 * navbatlarda ko'rinmaydi — lekin RO'YXATDAN YO'QOLMAYDI: belgilagan odam
 * «hech narsa bo'lmadi» deb o'ylamasligi uchun u chizilgan holda, qizil
 * belgi bilan turadi.
 *
 * Ro'yxatni qo'lda yozma — shu funksiyani chaqir. Ilgari `'lost' ||
 * 'cancelled'` bir jadvalda yozilgan, ikkinchisida esa unutilgan edi va
 * bekor qilingan buyum tayyor buyurtma kartasida oddiy qatordek ko'rinardi.
 */
export const TERMINAL_ITEM_STATUSES = ['cancelled', 'lost'] as const;

export function isTerminalItemStatus(status?: string | null): boolean {
  return (
    !!status &&
    (TERMINAL_ITEM_STATUSES as readonly string[]).includes(status)
  );
}

/** Hisobga kiradigan (tirik) buyumlar — sanoq va summalar shular bo'yicha. */
export function liveItems<T extends { itemStatus?: string | null }>(
  items: readonly T[],
): T[] {
  return items.filter((item) => !isTerminalItemStatus(item.itemStatus));
}

/**
 * NIMA BO'LGANI — to'rt xil holat, har biri boshqacha o'qiladi.
 *
 * Farq MA'LUMOTDA bor:
 * - `lostFromStatus === 'pending_intake'` — sexga kelmadi;
 * - javon/ombor/tayyor bosqichidan — sexdan berishda topilmadi;
 * - boshqa bosqich — yo'qolgan;
 * - `cancelled` — bekor qilingan.
 */
export type TerminalItemKind =
  | 'not_arrived'
  | 'missing_at_dispatch'
  | 'lost'
  | 'cancelled';

export interface TerminalItemSource {
  itemStatus?: string | null;
  lostFromStatus?: string | null;
  lostReason?: string | null;
  cancelReason?: string | null;
}

export interface TerminalItemView {
  kind: TerminalItemKind;
  labelKey: string;
  explainKey: string;
  reason: string | null;
  fromStatus: string | null;
}

const clean = (text?: string | null) => {
  const value = text?.trim();
  return value ? value : null;
};

export function resolveTerminalItem(
  item: TerminalItemSource,
): TerminalItemView | null {
  if (item.itemStatus === 'cancelled') {
    return {
      kind: 'cancelled',
      labelKey: 'orderDetail.itemRemoval.state.cancelled.label',
      explainKey: 'orderDetail.itemRemoval.state.cancelled.explain',
      reason: clean(item.cancelReason),
      fromStatus: null,
    };
  }

  if (item.itemStatus !== 'lost') return null;

  if (item.lostFromStatus === 'pending_intake') {
    return {
      kind: 'not_arrived',
      labelKey: 'orderDetail.itemRemoval.state.notArrived.label',
      explainKey: 'orderDetail.itemRemoval.state.notArrived.explain',
      reason: clean(item.lostReason),
      fromStatus: null,
    };
  }

  if (isDispatchMissingStatus(item.lostFromStatus)) {
    return {
      kind: 'missing_at_dispatch',
      labelKey: 'orderDetail.itemRemoval.state.missingAtDispatch.label',
      explainKey: 'orderDetail.itemRemoval.state.missingAtDispatch.explain',
      reason: clean(item.lostReason),
      fromStatus: clean(item.lostFromStatus),
    };
  }

  return {
    kind: 'lost',
    labelKey: 'orderDetail.itemRemoval.state.lost.label',
    explainKey: item.lostFromStatus
      ? 'orderDetail.itemRemoval.state.lost.explainFrom'
      : 'orderDetail.itemRemoval.state.lost.explain',
    reason: clean(item.lostReason),
    fromStatus: clean(item.lostFromStatus),
  };
}
