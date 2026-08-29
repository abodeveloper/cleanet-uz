import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney } from '@/lib/number-format';
import { formatRemaining, whenLabel } from './notification-format';
import type { AppNotification } from '../types/notification.types';

export interface RenderedNotification {
  title: string;
  body: string | null;
}

// `data.msg` bo'lmagan (eski) bildirishnomalar uchun `type` -> xabar kaliti zaxirasi.
// Variantli turlar uchun standart variant olinadi. Vaqtga bog'liq eslatmalar
// (pickup_reminder, delivery_reminder) va debt bu yerda yo'q — ular parametrsiz
// to'liq ko'rinmaydi, shuning uchun eski xolatда saqlangan matn ko'rsatiladi.
const TYPE_TO_MSG: Record<string, string> = {
  order_created: 'new_order_open',
  pickup_driver_assigned: 'pickup_assigned',
  order_claimed: 'order_claimed',
  intake_pending: 'intake_pending_pickup',
  pickup_items_recorded: 'pickup_items_recorded',
  order_items_added: 'order_items_added',
  item_washed: 'item_washed',
  item_rewash: 'item_rewash',
  order_packaged: 'order_packaged',
  delivery_driver_assigned: 'delivery_assigned',
  delivery_rescheduled: 'delivery_rescheduled',
  delivery_completed: 'delivery_completed',
  returned_from_delivery: 'returned_from_delivery',
  returned_for_rewash: 'returned_for_rewash',
  payment_received: 'payment_received',
  payment_handover_confirmed: 'payment_handover_confirmed_cash',
  debt_repaid: 'debt_repaid',
  amount_waived: 'amount_waived',
  order_closed: 'order_closed',
  washer_join_requested: 'washer_join_requested',
  packager_join_requested: 'packager_join_requested',
  washer_joined: 'washer_joined_approved',
  packager_joined: 'packager_joined_approved',
  storage_requested: 'storage_requested',
  storage_confirmed: 'storage_confirmed',
  storage_retrieval_prior: 'storage_prior',
  storage_retrieval_today: 'storage_today',
  followup_reminder: 'followup_reminder',
  quality_call_reminder: 'quality_call_reminder',
  quality_complaint: 'quality_complaint',
  express_waiting: 'express_waiting',
  priority_changed: 'priority_changed_express',
  express_stuck_wash: 'express_stuck_wash',
  express_stuck_pack: 'express_stuck_pack',
  express_stuck_ready: 'express_stuck_ready',
};

// Bildirishnomani joriy tilda chizadi. Backend `data.msg` (xabar kaliti) va xom
// parametrlarni beradi; bu yerda tarjima + tilga mos formatlash bo'ladi.
// `msg` bo'lmasa (eski yozuv yoki mijoz xabari) — saqlangan matn ko'rsatiladi.
// Eski joyida xabarlar `new_order_open` kaliti bilan saqlangan — fulfillmentMode
// yoki matndan aniqlab to'g'ri kalitga o'tkazamiz.
function resolveNotifMsg(
  n: AppNotification,
  rawMsg: string | null,
): string | null {
  let msg = rawMsg;
  const data = n.data ?? {};
  const mode = data.fulfillmentMode;
  const isOnSite =
    mode === 'on_site' ||
    (typeof n.title === 'string' && /joyida yuvish/i.test(n.title)) ||
    (typeof n.body === 'string' && /joyida yuvish/i.test(n.body));

  if (isOnSite && msg) {
    const remap: Record<string, string> = {
      new_order_open: 'onsite_order_open',
      new_order_open_express: 'onsite_order_open_express',
      pickup_assigned: 'onsite_assigned',
      pickup_assigned_express: 'onsite_assigned_express',
      order_claimed: 'onsite_order_claimed',
      pickup_reminder: 'onsite_reminder',
      pickup_reminder_open: 'onsite_reminder_open',
      delivery_completed: 'onsite_completed',
      express_waiting: 'express_waiting_onsite',
    };
    msg = remap[msg] ?? msg;
  }
  return msg;
}

export function useRenderNotification() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (n: AppNotification): RenderedNotification => {
    const data = n.data ?? {};
    const rawMsg =
      (typeof data.msg === 'string' ? data.msg : null) ?? TYPE_TO_MSG[n.type] ?? null;
    const msg = resolveNotifMsg(n, rawMsg);
    if (!msg) {
      return { title: n.title, body: n.body };
    }

    // Tilga mos formatlangan qo'shimcha parametrlar.
    const params: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string' || typeof v === 'number') params[k] = v;
    }
    // `{{n}}` = buyurtma raqami (qisqartma).
    if (typeof data.orderNumber === 'number') params.n = data.orderNumber;
    if (typeof data.minutes === 'number') {
      params.remaining = formatRemaining(data.minutes, t);
    }
    if (typeof data.scheduledAt === 'string') {
      params.when = whenLabel(data.scheduledAt, t, formatDateTime);
    }
    if (data.amount != null) {
      params.amount = formatMoney(String(data.amount));
    }

    const title = t(`notif.${msg}.title`, params);
    const bodyKey = `notif.${msg}.body`;
    const body = t(bodyKey, params);
    return { title, body: body === bodyKey ? null : body };
  };
}
