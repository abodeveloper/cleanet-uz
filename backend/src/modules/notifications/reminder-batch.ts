import type { RoutedNotification } from './notification.types';
import { toldLineUz, type ToldParty } from './told-line';

/**
 * Vaqtli eslatmalar BIR TEKSHIRUVDA bir odamga bitta xabar bo'lib boradi
 * (2026-11-23, rahbar: «bir paytda bo'lsa ham 2 ta bo'lib kelyapti»).
 * Soat 18:00 da beshta buyurtmaning muddati o'tsa — besh xabar emas, bitta:
 * «5 ta buyurtmaning tayyor bo'lish muddati o'tdi» va ostida ro'yxat
 * (`data.people`: «№ 10, Abbos Ibragimov»).
 *
 * Guruh = qabul qiluvchi × xabar TURI (`kind` — `_watch`/`_open` siz msg) ×
 * kuzatuvchi belgisi. Bittasi bo'lsa xabar o'zgarmaydi. Xabar turi
 * (`type`) va `watch` saqlanadi — mavzu va shaxsiy sozlama avvalgidek ishlaydi.
 */
export const REMINDER_BATCH_KINDS = [
  'loss_case_overdue',
  'debt_prior',
  'debt_today',
  'pickup_reminder',
  'onsite_reminder',
  'delivery_reminder',
  'storage_prior',
  'storage_today',
  'promise_prior',
  'promise_today',
  'promise_overdue',
  'item_dry_ready',
  'item_work_dry_ready',
  'express_waiting',
  'urgent_waiting',
  'express_stuck_wash',
  'express_stuck_pack',
  'express_stuck_ready',
  'urgent_stuck_wash',
  'urgent_stuck_pack',
  'urgent_stuck_ready',
  // Logistika muammolari (`LogisticsAttentionNotifier`)
  'logistics_unassigned_overdue',
  'logistics_driver_overdue',
  'logistics_stuck_en_route',
  'logistics_stuck_in_van',
  'logistics_stuck_handover',
  'logistics_missing_coords',
  'logistics_visit_failed',
] as const;
export type ReminderBatchKind = (typeof REMINDER_BATCH_KINDS)[number];

/** Telegram/push matni (ilovada `notif.fmt.batch.<kind>` to'rt tilda). */
const BATCH_TITLE_UZ: Record<ReminderBatchKind, (n: number) => string> = {
  loss_case_overdue: (n) => `${n} ta topilmagan buyum ishining muddati o'tdi`,
  debt_prior: (n) => `${n} ta mijozning qarz muddati ertaga tugaydi`,
  debt_today: (n) => `${n} ta mijozning qarz muddati bugun tugaydi`,
  pickup_reminder: (n) => `${n} ta buyurtmani olib kelish vaqti yaqinlashdi`,
  onsite_reminder: (n) => `${n} ta tashrif vaqti yaqinlashdi`,
  delivery_reminder: (n) => `${n} ta buyurtmani yetkazish vaqti yaqinlashdi`,
  storage_prior: (n) => `${n} ta buyurtmani ertaga ombordan topshirish kerak`,
  storage_today: (n) => `${n} ta buyurtmani bugun ombordan topshirish kerak`,
  promise_prior: (n) => `${n} ta buyurtma ertaga tayyor bo'lishi kerak`,
  promise_today: (n) => `${n} ta buyurtma bugun tayyor bo'lishi kerak`,
  promise_overdue: (n) => `${n} ta buyurtmaning tayyor bo'lish muddati o'tdi`,
  item_dry_ready: (n) => `${n} ta buyum qadoqlashga tayyor`,
  item_work_dry_ready: (n) =>
    `${n} ta buyum qurigan bo'lishi mumkin, ish kutmoqda`,
  express_waiting: (n) => `${n} ta tezkor buyurtma hali olinmadi`,
  urgent_waiting: (n) => `${n} ta shoshilinch buyurtma hali olinmadi`,
  express_stuck_wash: (n) => `${n} ta tezkor buyurtma yuvishni kutmoqda`,
  express_stuck_pack: (n) => `${n} ta tezkor buyurtma qadoqlashni kutmoqda`,
  express_stuck_ready: (n) => `${n} ta tezkor buyurtma yetkazishni kutmoqda`,
  urgent_stuck_wash: (n) => `${n} ta shoshilinch buyurtma yuvishni kutmoqda`,
  urgent_stuck_pack: (n) => `${n} ta shoshilinch buyurtma qadoqlashni kutmoqda`,
  urgent_stuck_ready: (n) => `${n} ta shoshilinch buyurtma yetkazishni kutmoqda`,
  logistics_unassigned_overdue: (n) => `${n} ta kechikkan ish hech kimga berilmagan`,
  logistics_driver_overdue: (n) => `${n} ta ish kelishilgan vaqtdan kechikdi`,
  logistics_stuck_en_route: (n) => `${n} ta mijozga hali yetib borilmadi`,
  logistics_stuck_in_van: (n) => `${n} ta buyurtma gilami mashinada qolib ketdi`,
  logistics_stuck_handover: (n) => `${n} ta buyurtma tsexda qabulni kutmoqda`,
  logistics_missing_coords: (n) => `${n} ta mijozning xaritada nuqtasi yo‘q`,
  logistics_visit_failed: (n) => `${n} ta mijoz topilmadi`,
};

/** Ro'yxat ochiladigan sahifa (bitta buyurtma emas). */
const BATCH_URL: Partial<Record<ReminderBatchKind, string>> = {
  loss_case_overdue: '/losses',
  debt_prior: '/debtors',
  debt_today: '/debtors',
  storage_prior: '/warehouse',
  storage_today: '/warehouse',
  item_work_dry_ready: '/workshop/works',
  express_waiting: '/orders',
  urgent_waiting: '/orders?urgent=true',
  urgent_stuck_wash: '/orders?urgent=true',
  urgent_stuck_pack: '/orders?urgent=true',
  urgent_stuck_ready: '/orders?urgent=true',
};

/** `promise_overdue` ← `promise_overdue`; `pickup_reminder_open` → `pickup_reminder`. */
export function reminderBatchKind(msg: unknown): ReminderBatchKind | null {
  if (typeof msg !== 'string') return null;
  const base = msg.replace(/_(watch|open|mine|intake)$/, '');
  return (REMINDER_BATCH_KINDS as readonly string[]).includes(base)
    ? (base as ReminderBatchKind)
    : null;
}

/** Ro'yxat qatori: «№ 10, Abbos Ibragimov» (bor ma'lumot bilan). */
function lineOf(n: RoutedNotification): string {
  const d = n.data ?? {};
  const num = d.orderNumber != null ? `№ ${String(d.orderNumber)}` : null;
  const name = d.customerName ?? d.customer;
  const who = typeof name === 'string' && name ? name : null;
  return [num, who].filter(Boolean).join(', ') || n.title;
}

/** Logistikada bajaruvchining ro'yxati o'z sahifasida, ofisniki — taxtada. */
function batchUrl(kind: ReminderBatchKind, first: RoutedNotification): string {
  if (!kind.startsWith('logistics_')) return BATCH_URL[kind] ?? '/orders';
  return !first.watch && typeof first.data?.url === 'string'
    ? first.data.url
    : '/operations/logistics';
}

export function batchStaffNotifications(items: RoutedNotification[]): RoutedNotification[] {
  const out: RoutedNotification[] = [];
  const groups = new Map<string, RoutedNotification[]>();
  for (const n of items) {
    const kind = reminderBatchKind(n.data?.msg);
    if (!kind) {
      out.push(n);
      continue;
    }
    // Yuqoriga chiqqani alohida: «ofisga aytilgan» faqat o'shalarga tegishli.
    // Operatorda o'ziniki ham alohida — boshqa yorliqda turadi (`operator-tab.ts`).
    const key = `${n.recipientId}|${kind}|${n.watch ? 1 : 0}|${String(n.data?.toldTo ?? '')}|${String(n.mine ?? '')}`;
    const list = groups.get(key) ?? [];
    list.push(n);
    groups.set(key, list);
  }
  for (const list of groups.values()) {
    if (list.length === 1) {
      out.push(list[0]);
      continue;
    }
    const first = list[0];
    const kind = reminderBatchKind(first.data?.msg)!;
    const lines = list.map(lineOf);
    // Ro'yxatda O'ZI ochgani bormi — operator «8 ta buyurtma» ichidan
    // o'zinikini qidirmasin (ekran faqat operatorga ko'rsatadi).
    const own = list
      .filter((n) => n.data?.openedById === n.recipientId)
      .map((n) => String(n.data?.orderNumber));
    out.push({
      recipientId: first.recipientId,
      category: first.category,
      type: first.type,
      ...(first.watch ? { watch: true } : {}),
      title: BATCH_TITLE_UZ[kind](list.length),
      body:
        lines.slice(0, 8).join(' · ') +
        (lines.length > 8 ? ` · yana ${lines.length - 8} ta` : '') +
        (first.data?.toldTo
          ? ` · ${toldLineUz(first.data.toldTo as ToldParty, Number(first.data.toldMinutes))}`
          : ''),
      data: {
        msg: 'reminder_batch',
        batchKind: kind,
        count: list.length,
        url: batchUrl(kind, first),
        ...(first.data?.toldTo
          ? { toldTo: first.data.toldTo, toldMinutes: first.data.toldMinutes }
          : {}),
        people: lines.map((name) => ({ name })),
        ...(own.length
          ? { ownCount: own.length, ownOrders: `№ ${own.slice(0, 8).join(', ')}` }
          : {}),
      },
      ...(first.mine !== undefined ? { mine: first.mine } : {}),
      ...(list.every((n) => n.quiet) ? { quiet: true } : {}),
      ...(first.repeatKey ? { repeatKey: first.repeatKey } : {}),
    });
  }
  return out;
}
