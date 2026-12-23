import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  TERMINAL_ITEM_STATUSES,
} from '../enums';

/**
 * «Vaqtida tayyor bo'ldi» — bitta qoida, SQL bo'laklari (`orders o`).
 *
 * Buyurtma MUDDATI kelgan kunga yoziladi, yopilgan kuniga emas: hali
 * tugamagan kechikkani hech qaysi kunga tushmay, foiz yaxshi ko'rinardi.
 * Shu sabab «Tahlil» 89%, «Tsex» esa o'sha kunlarga 71% derdi (2026-12-23).
 */

/** Birinchi va'da: muddatni surish kechikishni o'chirmaydi. */
export const DUE_AT_SQL = `COALESCE(o.original_promised_at, o.promised_at)`;

/** Tayyor bo'lgan payt; eski yozuvda `ready_at` yo'q — yopilish. */
export const DUE_READY_SQL = `COALESCE(o.ready_at, o.completed_at)`;

const list = (values: readonly string[]) =>
  values.map((v) => `'${v}'`).join(', ');

/**
 * Hisobga kiradigan buyurtma. Bekor qilingani va hech bir buyumi tsexga yetib
 * kelmagani kirmaydi: ikkinchisi olib kelishning ishi.
 */
export const DUE_ORDER_SQL = `o.fulfillment_mode::text = '${OrderFulfillmentMode.WORKSHOP}'
        AND o.status::text <> '${OrderLifecycleStatus.CANCELLED}'
        AND EXISTS (SELECT 1 FROM order_items i
                     WHERE i.order_id = o.id
                       AND i.item_status::text NOT IN (${list([
                         ...TERMINAL_ITEM_STATUSES,
                         OrderLifecycleStatus.PENDING,
                         OrderLifecycleStatus.IN_TRANSIT,
                       ])}))`;
