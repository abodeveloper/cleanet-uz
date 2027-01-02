import { withPayName } from '@/modules/payments/utils/pay-name';
import { rewashRuleSentence, type RewashRule } from '@/modules/payroll/rewash';
import { useTranslation } from '@/i18n';
import { tierLines } from '@/modules/incentives/tier-text';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatNumber } from '@/lib/number-format';
import { moneyPlaceLabel } from '../../money/place-label';
import { formatHours, formatRemaining, whenLabel } from './notification-format';
import {
  cardTimeWindow,
  describeTimeWindow,
  type TimeWindowKind,
} from '../../orders/utils/time-window';
import type { AppNotification } from '../types/notification.types';
import { describeRateDiff, type WorkRateDiff } from '../../payroll/rate-changes';
import { isInitialBaseRate } from '../../payroll/base-rate-history';

export interface RenderedNotification {
  title: string;
  /** Bitta qatorga yig'ilgan tafsilot — toast va push uchun. */
  body: string | null;
  /**
   * Tafsilot qatorlari — ro'yxatda TAG-MA-TAG chiziladi.
   *
   * «Mijoz: … · Jami: … · Qarz: …» bitta xatboshiga tiqilganda ko'z qayerda
   * bir fakt tugab, ikkinchisi boshlanganini ilg'amaydi — ayniqsa matn
   * qatorlararo o'ralib ketganda. Har fakt o'z qatorida bo'lsa o'qish oson.
   */
  lines: string[];
}

/** Faqat shoshilinch emoji — tezkor ⚡ qoladi (uni Lucide bilan almashtirmaymiz). */
function stripTitleEmoji(title: string): string {
  return title.replace(/^(?:⚠️|🔴)\s*/u, '');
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
  // Eski yozuvlar (`data.msg` yo'q) uchun naqd varianti. Yangi Click/terminal
  // tasdiqlari `payment_handover_confirmed_digital` msg bilan yoziladi.
  payment_handover_confirmed: 'payment_handover_confirmed_cash',
  payment_handover_rejected: 'payment_handover_rejected_penalty',
  debt_repaid: 'debt_repaid',
  amount_waived: 'amount_waived',
  waiver_requested: 'waiver_requested',
  waiver_approved: 'waiver_approved',
  waiver_rejected: 'waiver_rejected',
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
  customer_rating_low: 'customer_rating_low',
  bot_order_request: 'bot_order_request',
  instagram_request: 'instagram_request',
  instagram_message: 'instagram_message',
  telegram_message: 'telegram_message',
  order_request_assigned: 'order_request_assigned',
  order_request_callback: 'order_request_callback',
  missed_call_request: 'missed_call_request',
  order_request_slow: 'order_request_slow',
  order_request_soon: 'order_request_soon',
  order_request_owed: 'order_request_owed',
  order_request_late: 'order_request_late',
  express_waiting: 'express_waiting',
  urgent_waiting: 'urgent_waiting',
  order_marked_urgent: 'order_marked_urgent',
  order_urgent_cleared: 'order_urgent_cleared',
  order_type_changed: 'order_type_changed_express',
  promise_recalculated: 'promise_recalculated',
  express_stuck_wash: 'express_stuck_wash',
  express_stuck_pack: 'express_stuck_pack',
  express_stuck_ready: 'express_stuck_ready',
  urgent_stuck_wash: 'urgent_stuck_wash',
  urgent_stuck_pack: 'urgent_stuck_pack',
  urgent_stuck_ready: 'urgent_stuck_ready',
  logistics_unassigned_overdue: 'logistics_unassigned_overdue',
  logistics_absent_holds: 'logistics_absent_holds',
  logistics_vehicle_broken: 'logistics_vehicle_broken',
  logistics_vehicle_rescue: 'logistics_vehicle_rescue',
  logistics_vehicle_unsafe: 'logistics_vehicle_unsafe',
  logistics_driver_overdue: 'logistics_driver_overdue',
  logistics_stuck_en_route: 'logistics_stuck_en_route',
  logistics_stuck_in_van: 'logistics_stuck_in_van',
  logistics_stuck_handover: 'logistics_stuck_handover',
  logistics_signal_lost: 'logistics_signal_lost',
  logistics_missing_coords: 'logistics_missing_coords',
  logistics_pause_overrun: 'logistics_pause_overrun',
  logistics_visit_mismatch: 'logistics_visit_mismatch',
  logistics_visit_failed: 'logistics_visit_failed',
  logistics_driver_shortage: 'logistics_driver_shortage',
  logistics_drivers_called: 'logistics_drivers_called',
  off_hours_order_open: 'off_hours_order_open',
  off_hours_order_unclaimed: 'off_hours_order_unclaimed',
};

type Params = Record<string, string | number>;

// Tafsilot qatorlarining ajratgichi — backend ham shu belgini ishlatadi.
const SEP = ' · ';
const PLACEHOLDER = /\{\{(\w+)\}\}/g;

function fill(template: string, params: Params): string {
  return template.replace(PLACEHOLDER, (_, key: string) =>
    String(params[key] ?? ''),
  );
}

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

function complete(text: string, params: Params): boolean {
  return placeholders(text).every(
    (key) => params[key] !== undefined && params[key] !== '',
  );
}

/** Saqlangan (eski) matnni ham xuddi shunday qatorlarga bo'lamiz. */
function splitLines(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(SEP)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Tafsilot qatorini `·` bo'yicha bo'lib, ma'lumoti yetmagan qismlarni
 * TASHLAB YUBORADI.
 *
 * Nega kerak: bir xil shablon ham yangi, ham eski yozuvga tushadi. Eski
 * yozuvda mijoz ismi yoki summa yo'q — o'shanda «Mijoz:  ·  qabul qildi»
 * kabi kesik matn chiqmasligi kerak. Shu tufayli har bir ixtiyoriy qism
 * uchun alohida kalit yaratish ham shart emas.
 */
function fillSegments(template: string, params: Params): string[] {
  return template
    .split(SEP)
    .filter((seg) => complete(seg, params))
    .map((seg) => fill(seg, params).trim())
    .filter(Boolean);
}

type TFn = (key: string, params?: Params) => string;

/** Tarjima topilmasa `t()` kalitning o'zini qaytaradi — buni `null` deb olamiz. */
function translated(t: TFn, key: string): string | null {
  const value = t(key);
  return value === key ? null : value;
}

/**
 * «Kim qildi» — LAVOZIM + ISM ("Haydovchi Bekzod Ergashev").
 * Lavozim oldinda: xodim avval qaysi bosqich haqida ekanini ilg'aydi.
 */
function actorText(
  role: string | null,
  name: string | null,
  t: TFn,
): string | null {
  const roleLabel = role ? translated(t, `roles.${role}`) : null;
  if (roleLabel && name) return `${roleLabel} ${name}`;
  return name || roleLabel || null;
}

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
      new_order_open_urgent: 'onsite_order_open_urgent',
      pickup_assigned: 'onsite_assigned',
      pickup_assigned_express: 'onsite_assigned_express',
      pickup_assigned_urgent: 'onsite_assigned_urgent',
      order_claimed: 'onsite_order_claimed',
      pickup_reminder: 'onsite_reminder',
      pickup_reminder_open: 'onsite_reminder_open',
      delivery_completed: 'onsite_completed',
      express_waiting: 'express_waiting_onsite',
      express_waiting_watch: 'express_waiting_onsite_watch',
      urgent_waiting: 'urgent_waiting_onsite',
      urgent_waiting_watch: 'urgent_waiting_onsite_watch',
    };
    msg = remap[msg] ?? msg;
  }
  return msg;
}

/** Ro'yxatda ko'pi bilan shuncha odam; qolgani «yana N kishi». */
export const NOTIFICATION_PEOPLE_MAX = 8;

export function peopleLines(raw: unknown, t: TFn, moreKey = 'notif.fmt.andMore'): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const people = raw
    .map((p) =>
      p && typeof p === 'object'
        ? actorText(
            typeof (p as { role?: unknown }).role === 'string'
              ? ((p as { role: string }).role)
              : null,
            typeof (p as { name?: unknown }).name === 'string'
              ? ((p as { name: string }).name)
              : null,
            t,
          )
        : null,
    )
    .filter((x): x is string => Boolean(x));
  if (people.length === 0) return null;
  const shown = people.slice(0, NOTIFICATION_PEOPLE_MAX);
  const rest = people.length - shown.length;
  return [
    ...shown.map((p) => `• ${p}`),
    ...(rest > 0 ? [t(moreKey, { count: rest })] : []),
  ];
}

/**
 * Ertalabki tahlil topilmalari — kodlar (`stuck_stage` …) foydalanuvchi
 * tilida, har biri o'z qatorida. Noma'lum kod (yangi backend, eski
 * frontend) tashlab yuboriladi — xom kalit ekranga chiqmasin.
 */
export function healthFindingLines(raw: unknown, t: TFn): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const lines = raw
    .filter((id): id is string => typeof id === 'string')
    .map((id) => translated(t, `notif.fmt.healthFinding.${id}`))
    .filter((x): x is string => Boolean(x))
    .map((label) => `• ${label}`);
  return lines.length > 0 ? lines : null;
}

export function useRenderNotification() {
  const { t } = useTranslation();
  const { formatDateTime, formatDateAbsolute } = useFormatDate();

  return (n: AppNotification): RenderedNotification => {
    const data = n.data ?? {};
    const rawMsg =
      (typeof data.msg === 'string' ? data.msg : null) ?? TYPE_TO_MSG[n.type] ?? null;
    const msg = resolveNotifMsg(n, rawMsg);
    if (!msg) {
      return {
        title: stripTitleEmoji(n.title),
        body: n.body,
        lines: splitLines(n.body),
      };
    }

    // Tilga mos formatlangan qo'shimcha parametrlar.
    const params: Params = {};
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string' || typeof v === 'number') params[k] = v;
    }
    // `{{n}}` = buyurtma raqami (qisqartma).
    if (typeof data.orderNumber === 'number') params.n = data.orderNumber;
    if (typeof data.minutes === 'number') {
      params.remaining = formatRemaining(data.minutes, t);
    }
    // Quritish soatda aytiladi («24 soat»), «1 kun» emas.
    if (typeof data.dryingMinutes === 'number') {
      params.drying = formatHours(data.dryingMinutes, t);
    }
    // Past baho sababi — kod, nomi foydalanuvchi tilida.
    if (typeof data.ratingReason === 'string' && data.ratingReason) {
      params.reason =
        translated(t, `ratingReasons.${data.ratingReason}`) ?? data.ratingReason;
    }
    // Buyurtma holati xom kod (`washing`) bo'lib keladi — nomi foydalanuvchi tilida.
    for (const key of ['stage', 'toStage'] as const) {
      const code = data[key];
      if (typeof code === 'string' && code) {
        params[key] = translated(t, `orderStatus.${code}`) ?? code;
      }
    }
    // Ko'rsatkich kuzatuvi: kod (`revenue`) → nom foydalanuvchi tilida.
    if (typeof data.metric === 'string' && data.metric) {
      params.metric =
        translated(t, `assistant.actions.watchMetric.metric.${data.metric}`) ??
        data.metric;
    }
    if (typeof data.value === 'number') params.value = formatNumber(String(data.value));
    // AI yuboradigan hisobot: summalar guruhlanadi, valyuta shablonda.
    for (const key of [
      'revenueSum',
      'expenseSum',
      'debtSum',
      'cashSum',
      'balanceSum',
      'paidSum',
    ] as const) {
      if (typeof data[key] === 'number') params[key] = formatNumber(String(data[key]));
    }
    if (typeof data.paidOn === 'string') params.paidOn = formatDateAbsolute(data.paidOn);
    if (typeof data.nextDay === 'string') params.nextDay = formatDateAbsolute(data.nextDay);
    if (typeof data.scheduledAt === 'string') {
      // Oraliq bo'lsa — mijoz aytganidek («Bugun, 14:00–17:00»,
      // «Ertaga, kun davomida»), aks holda eski aniq vaqt.
      params.when =
        (typeof data.windowKind === 'string' &&
          describeTimeWindow(
            t,
            cardTimeWindow({
              scheduledAt: data.scheduledAt,
              windowEnd: typeof data.windowEnd === 'string' ? data.windowEnd : null,
              windowKind: data.windowKind as TimeWindowKind,
            }),
          )) ||
        whenLabel(data.scheduledAt, t, formatDateTime);
    }
    // FAQAT raqam — valyuta so'zi shablonda turadi (`{{amount}} so'm`).
    // `formatMoney` bu yerga yaramaydi: u «so'm» ni o'zi qo'shadi (natijada
    // «10 000 so'm so'm») va uni hamma tilda o'zbekcha yozadi.
    if (data.amount != null) {
      params.amount = formatNumber(String(data.amount));
    }
    if (data.debt != null) {
      params.debt = formatNumber(String(data.debt));
    }
    // Click/terminal farqi: yozilgan vs kassada ko‘rilgan summa.
    if (data.claimed != null) {
      params.claimed = formatNumber(String(data.claimed));
    }
    if (data.verified != null) {
      params.verified = formatNumber(String(data.verified));
    }
    // Naqd topshirish: kutilgan va kassir qabul qilgan summa.
    for (const key of ['expected', 'accepted'] as const) {
      if (data[key] != null) params[key] = formatNumber(String(data[key]));
    }
    // To'lov usuli xom kod bo'lib keladi (`cash`/`click`/`terminal`). Eski
    // yozuvlarda tayyor nom saqlangan — o'shanda uni o'zini ko'rsatamiz.
    if (typeof data.method === 'string' && data.method) {
      params.method =
        translated(t, `notif.method.${data.method}`) ?? data.method;
    }
    // Chiqim kategoriyasi ham xom kod (`chemicals`) bo'lib keladi — nomi
    // foydalanuvchi tilida shu yerda qo'yiladi.
    if (typeof data.category === 'string' && data.category) {
      params.category =
        translated(t, `expenses.categories.${data.category}`) ?? data.category;
    }
    // Kassa nomi bazada SAQLANMAYDI — turi va egasidan chiqadi
    // (`fromKind` + `fromName`), shuning uchun foydalanuvchi tilida.
    for (const side of ['from', 'to'] as const) {
      const kind = data[`${side}Kind`];
      if (
        kind === 'cash_drawer' ||
        kind === 'owner_cash' ||
        kind === 'bank' ||
        kind === 'card' ||
        kind === 'click' ||
        kind === 'rahmat'
      ) {
        // Kartada bu karta NOMI, kassada — egasining ismi.
        const raw = data[`${side}Name`];
        const name = typeof raw === 'string' ? raw : null;
        const l = moneyPlaceLabel({ kind, userName: name, name });
        params[side] = t(l.key, l.params);
      }
    }
    // Jarima turi xom kod (`lost_item`) — nomi foydalanuvchi tilida.
    if (typeof data.penaltyType === 'string' && data.penaltyType) {
      params.penaltyType =
        translated(t, `penaltyTypes.${data.penaltyType}`) ?? data.penaltyType;
    }
    // To'xtash sababi va daqiqalari — backend matni o'zbekcha, ilova tilida
    // koddan chiziladi (`logistics_pause_overrun`).
    if (typeof data.pauseReason === 'string' && data.pauseReason) {
      params.reason =
        translated(t, `tasks.driver.trip.reason.${data.pauseReason}`) ?? data.pauseReason;
    }
    if (typeof data.plannedMinutes === 'number') {
      params.planned = formatRemaining(data.plannedMinutes, t);
    }
    if (typeof data.elapsedMinutes === 'number') {
      params.duration = formatRemaining(data.elapsedMinutes, t);
    }
    // Haydovchi buyurtmani qaytarish sababi (`DRIVER_RETURN_REASONS`) va izohi.
    if (typeof data.returnReason === 'string' && data.returnReason) {
      params.reason =
        translated(t, `dispatch.returnReason.${data.returnReason}`) ?? data.returnReason;
    }
    if (typeof data.returnNote === 'string' && data.returnNote) {
      params.note = data.returnNote;
    }
    // Yo'qotish ishi natijasi (`compensated`, `written_off` ...) — xuddi
    // shunday xom kod.
    if (typeof data.outcome === 'string' && data.outcome) {
      params.outcome =
        translated(t, `losses.outcome.${data.outcome}`) ?? data.outcome;
    }
    // Kim qilgani: lavozim + ism. Ikkalasi ham yo'q bo'lsa parametr
    // qo'yilmaydi — shablon o'rniga saqlangan matn ko'rsatiladi.
    const actor = actorText(
      typeof data.actorRole === 'string' ? data.actorRole : null,
      typeof data.actorName === 'string' ? data.actorName : null,
      t,
    );
    if (actor) params.actor = actor;
    else if (data.actorUnknown === true) params.actor = t('notif.fmt.someone');
    // Davomat: xodim LAVOZIM + ISM bilan («Yuvuvchi Azizbek Usmonov»).
    // Eski yozuvlarda lavozim yo'q — faqat ism qoladi.
    const employee = actorText(
      typeof data.employeeRole === 'string' ? data.employeeRole : null,
      typeof data.employee === 'string' ? data.employee : null,
      t,
    );
    if (employee) params.employee = employee;
    if (typeof data.customerName === 'string' && data.customerName) {
      params.customer = data.customerName;
    }
    // Xodim mijozga sovg'a berdi: nima (chegirma / bonus) va nima uchun.
    if (typeof data.giftKind === 'string') {
      const v = Number(data.giftValue ?? 0);
      params.gift =
        data.giftKind === 'bonus'
          ? t('notif.fmt.gift.bonus', { value: formatNumber(String(v)) })
          : typeof data.giftCode === 'string'
            ? t('notif.fmt.gift.code', {
                code: data.giftCode,
                value: data.giftRewardType === 'percent' ? `${v}%` : t('notif.fmt.money', { amount: formatNumber(String(v)) }),
              })
          : data.giftRewardType === 'percent'
            ? t('notif.fmt.gift.percent', { value: v })
            : t('notif.fmt.gift.amount', { value: formatNumber(String(v)) });
    }
    if (typeof data.giftReason === 'string' && data.giftReason) {
      params.reason = translated(t, `bonus.gift.reason.${data.giftReason}`) ?? data.giftReason;
    }
    // Tezkor buyurtma qotib qolganda — bosqichni hozir kim bajarayotgani.
    const holder = actorText(
      typeof data.holderRole === 'string' ? data.holderRole : null,
      typeof data.holderName === 'string' ? data.holderName : null,
      t,
    );
    if (holder) params.holder = holder;
    // Buyum sexga yetib kelmaganda: kim olib kelgan (haydovchi). Rahbar
    // xabardan chiqmay ikkala odam bilan ham gaplasha olsin.
    const driver = actorText(
      typeof data.driverRole === 'string' ? data.driverRole : null,
      typeof data.driverName === 'string' ? data.driverName : null,
      t,
    );
    if (driver) params.driver = driver;
    // Aralash to'lov qatorlari xom holda keladi — summa va usul nomi shu yerda
    // tilga moslanadi ("20 000 so'm Naqd + 30 000 so'm Click").
    if (Array.isArray(data.tender) && data.tender.length > 0) {
      params.breakdown = (data.tender as Record<string, unknown>[])
        .map((line) => {
          const sum = t('notif.fmt.money', {
            amount: formatNumber(String(line.amount ?? 0)),
          });
          const method =
            typeof line.method === 'string'
              ? (translated(t, `notif.method.${line.method}`) ?? line.method)
              : '';
          return method ? `${sum} ${method}` : sum;
        })
        .join(' + ');
    }

    // Qayta yuvish: jarima va qaytarilgan ish haqi — raqam, valyuta shablonda.
    if (data.penalty != null) params.penalty = formatNumber(String(data.penalty));
    if (data.payBack != null) params.payBack = formatNumber(String(data.payBack));
    // Qayta yuvish qoidasi xom keladi — jumla foydalanuvchi tilida
    // («Oxirgi 100 ta ishda 2 tagacha qaytish kechiriladi…»), summa alohida.
    // Eski xabarda `windowSize` yo'q — jumla oynani o'ylab topmaydi.
    if (data.rewashRule && typeof data.rewashRule === 'object') {
      const rule = data.rewashRule as {
        enabled: boolean;
        mode: RewashRule['mode'];
        freeQuota: number;
        windowSize?: number | null;
        amount: number;
      };
      const sentence = rewashRuleSentence(rule);
      params.rule = t(sentence.key, sentence.params);
      if (rule.enabled) params.ruleAmount = formatNumber(String(rule.amount));
    }
    // Tarif o'zgarishi: farq XOM keladi (`WorkRateDiff`) — matn shu yerda,
    // foydalanuvchi tilida («Gilam yuvish (yuvish): 1 500 → 1 700 so'm/m²»).
    if (data.rate && typeof data.rate === 'object') {
      params.rate = describeRateDiff(
        data.rate as WorkRateDiff,
        t,
        (v) => formatNumber(String(v)),
      );
    }
    // Qachondan: «hozirdan» yoki ANIQ sana («Ertaga» emas — xabar keyin
    // o'qilganda nisbiy so'z boshqa kunni ko'rsatib qolardi).
    if (data.effectiveNow === true) {
      params.since = t('notif.fmt.rateNow');
    } else if (typeof data.effectiveAt === 'string') {
      params.since = formatDateAbsolute(data.effectiveAt);
    } else if (
      typeof data.effectiveDay === 'string' &&
      !isInitialBaseRate(data.effectiveDay)
    ) {
      params.since = formatDateAbsolute(data.effectiveDay);
    }
    // Asosiy maosh: «oylik 3 000 000 so'm → oylik 3 500 000 so'm».
    if (typeof data.wageFrom === 'string' && typeof data.wageTo === 'string') {
      const part = (wage: string, amount: unknown) =>
        wage === 'none'
          ? t('rateChange.wage.none')
          : `${t(`rateChange.wage.${wage}`)} ${t('notif.fmt.money', {
              amount: formatNumber(String(amount ?? 0)),
            })}`;
      params.base = `${part(data.wageFrom, data.baseFrom)} → ${part(
        data.wageTo,
        data.baseTo,
      )}`;
    }

    // Rag'bat: pog'onalar XOM keladi — «400 m² → +200 so'm/m²».
    if (Array.isArray(data.tiers) && data.tiers.length > 0) {
      // Birlik va mukofot turi kelsa — rag'bat matnining o'zi («60 buyurtma
      // → +150 000 so'm»), eski yozuvda — m² li umumiy shakl.
      const unit = data.unit === 'sqm' || data.unit === 'orders' ? data.unit : null;
      const raw = (data.tiers as Record<string, unknown>[]).map((tier) => ({
        threshold: Number(tier.threshold ?? 0),
        reward: Number(tier.reward ?? 0),
      }));
      // Pog'ona matni ekrandagi zina bilan BIR XIL: yuqorisi «(50 000 o'rniga)»
      // — pog'onalar qo'shilmaydi. Eski yozuvda (birliksiz) — m² li shakl.
      params.tiers = unit
        ? tierLines(
            t,
            typeof data.scope === 'string' ? data.scope : undefined,
            typeof data.rewardKind === 'string' ? data.rewardKind : undefined,
            raw,
            { unit: t(`incentives.unit.${unit}`) },
          ).join('; ')
        : raw
            .map((tier) =>
              t('notif.fmt.tierLine', {
                threshold: formatNumber(String(tier.threshold)),
                reward: formatNumber(String(tier.reward)),
              }),
            )
            .join(', ');
    }
    // Rag'bat kuni — aniq sana (kun hisoblangan kun emas, ISH qilingan kun).
    if (typeof data.dayKey === 'string') {
      params.day = formatDateAbsolute(data.dayKey);
    }
    // Rag'bat DAVRI: kunlikda — kun, hafta/oyda — oraliq («22 — 28 sentabr»).
    if (typeof data.periodFrom === 'string') {
      params.period =
        data.period === 'day' || typeof data.periodTo !== 'string'
          ? formatDateAbsolute(data.periodFrom)
          : `${formatDateAbsolute(data.periodFrom)} — ${formatDateAbsolute(data.periodTo)}`;
    } else if (typeof data.dayKey === 'string') {
      params.period = formatDateAbsolute(data.dayKey);
    }
    // Botdan so'rov: mijoz tanlagan qulay vaqt — kod (`today` …).
    if (
      data.botWhen === 'today' ||
      data.botWhen === 'tomorrow' ||
      data.botWhen === 'agree'
    ) {
      params.botWhen = t(`notif.fmt.botWhen.${data.botWhen}`);
    }
    // Bir tekshiruvdagi bir turdagi eslatmalar bitta xabarda (`reminder-batch.ts`).
    if (typeof data.batchKind === 'string' && typeof data.count === 'number') {
      const key = `notif.fmt.batch.${data.batchKind}`;
      const text = t(key, { count: data.count });
      if (text !== key) params.batchTitle = text;
    }
    // Qayerda to'ldirildi — bot formasi, Kabinet yoki AI suhbati (eskisida yo'q).
    if (data.botVia === 'bot' || data.botVia === 'app' || data.botVia === 'ai') {
      params.botVia = t(`notif.fmt.botVia.${data.botVia}`);
    }
    // Mijoz tezkorni tanlagan — xizmatlar yonida (shablon o'zgarmaydi).
    if (data.botOrderType === 'express' && typeof params.services === 'string') {
      params.services = `${params.services} (${t('orderType.express')})`;
    }
    // Birlik — XOM kod keladi (`sqm` / `orders`), matni foydalanuvchi tilida.
    if (data.unit === 'sqm' || data.unit === 'orders') {
      params.unit = t(`incentives.unit.${data.unit}`);
    }
    for (const key of [
      'measure',
      'minimum',
      'reward',
      'threshold',
      'pot',
      'nextThreshold',
      'nextMinimum',
    ] as const) {
      if (typeof data[key] === 'number') {
        params[key] = formatNumber(String(data[key]));
      }
    }

    const payProvider = data.payName === 'Rahmat' ? 'rahmat' : null;
    const titleKey = `notif.${msg}.title`;
    const titleTpl = withPayName(t(titleKey), payProvider);
    // Sarlavha bo'linmaydi: to'ldirib bo'lmasa (eski yozuvda aktyor yo'q)
    // saqlangan sarlavha ishonchliroq.
    const title =
      titleTpl === titleKey || !complete(titleTpl, params)
        ? stripTitleEmoji(n.title)
        : stripTitleEmoji(fill(titleTpl, params));

    const bodyKey = `notif.${msg}.body`;
    const bodyTpl = withPayName(t(bodyKey), payProvider);
    const lines =
      bodyTpl === bodyKey ? [] : fillSegments(bodyTpl, params);
    // Odamlar RO'YXATI (masalan, ishga kelmaganlar) — har kishi o'z
    // qatorida, lavozimi bilan. Vergul bilan tizilgan ismlar bitta
    // xatboshiga o'ralib, kim qayerda tugashi bilinmasdi.
    const people = peopleLines(
      data.people,
      t,
      // Ro'yxatda buyurtmalar — «yana 158 kishi» emas.
      data.batchKind ? 'notif.fmt.andMoreItems' : undefined,
    );
    // «8 ta buyurtma» ichidan operatorning o'zinikilari — birinchi qatorda.
    if (people && n.shared && typeof data.ownOrders === 'string' && typeof data.ownCount === 'number') {
      people.unshift(t('notif.fmt.ownOfBatch', { count: data.ownCount, orders: data.ownOrders }));
    }
    // Ertalabki tahlil: sonlar qatori, ostida topilmalar ro'yxati.
    const findings = healthFindingLines(data.findings, t);
    // Shablon to'ldirilmasa (eski yozuvda parametr yo'q) — saqlangan matn.
    const finalLines = people
      ? people
      : findings
        ? [...lines, ...findings]
        : lines.length > 0
          ? lines
          : splitLines(n.body);
    // Yuqoriga chiqqan muammo: avval kimga va qachon aytilgani — nega endi
    // menga keldi degan savolga javob (`logistics-escalation.ts`).
    const told =
      typeof data.toldTo === 'string' && typeof data.toldMinutes === 'number' && lines.length + (people?.length ?? 0) > 0
        ? t(`notif.fmt.told.${data.toldTo}`, { time: formatRemaining(data.toldMinutes, t) })
        : null;
    if (told) finalLines.push(told);

    return {
      title,
      body: finalLines.length > 0 ? finalLines.join(SEP) : null,
      lines: finalLines,
    };
  };
}
