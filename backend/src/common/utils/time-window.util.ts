import { BadRequestException } from '@nestjs/common';
import {
  businessDayEndUtc,
  businessDayKeyOf,
  businessDayStartUtc,
  businessTime,
} from './business-time.util';

/**
 * KELISHILGAN VAQT — nuqta emas, ORALIQ.
 *
 * Gilam yuvishda mijoz kamdan-kam aniq soat aytadi: «kun davomida», «soat
 * 14 gacha», «tushdan keyin 2 bilan 5 orasida». Ilgari bitta ustun
 * (`*_scheduled_at`) bor edi va operator tasodifiy soat yozardi — «kun
 * davomida» deyilgan buyurtmaga 10:00 qo'yilib, 15:00 da borgan haydovchi
 * «5 soat kechikdi» bo'lib chiqardi. Onfleet (`completeAfter/Before`),
 * Routific, Yandex Routing, Urbantz — hammasida vaqt oralig'i va KECHIKISH
 * FAQAT ORALIQ OXIRIDAN sanaladi.
 *
 * Saqlash: `*_scheduled_at` — oraliq BOSHI (tartib va eslatma shunga
 * qaraydi, eski kod buzilmaydi), `*_window_end` — OXIRI, `*_window_kind` —
 * mijoz NIMA DEGANI (matn shunga qarab yoziladi). Turi yo'q eski yozuv —
 * aniq vaqt.
 */
export const TIME_WINDOW_KINDS = ['exact', 'range', 'until', 'day'] as const;
export type TimeWindowKind = (typeof TIME_WINDOW_KINDS)[number];

/**
 * Aniq vaqtda ham haydovchi daqiqasiga yetib bormaydi — yo'l, svetofor.
 * Shu muhlatdan keyingina «kechikdi». Qolgan turlarda muhlat yo'q: oraliq
 * oxirining o'zi chegara.
 */
export const EXACT_TIME_GRACE_MINUTES = 30;

export interface TimeWindow {
  at: Date | null;
  end: Date | null;
  kind: TimeWindowKind | null;
}

type DateInput = Date | string | null | undefined;

function toDate(v: DateInput): Date | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isTimeWindowKind(v: unknown): v is TimeWindowKind {
  return typeof v === 'string' && (TIME_WINDOW_KINDS as readonly string[]).includes(v);
}

/**
 * Mijozdan kelgan qiymatni SAQLANADIGAN shaklga keltiradi. Server mijozga
 * ishonmaydi: «kun davomida» chegaralari va «… gacha» boshi shu yerda
 * hisoblanadi, ya'ni mijoz qanday soat yuborsa ham natija bir xil.
 *
 * Eski mijoz faqat `at` yuboradi (`kind` yo'q) — bu aniq vaqt.
 */
export function normalizeTimeWindow(input: {
  at?: DateInput;
  end?: DateInput;
  kind?: string | null;
}): TimeWindow {
  const at = toDate(input.at);
  const end = toDate(input.end);
  const kind = input.kind ?? null;
  if (kind != null && !isTimeWindowKind(kind)) {
    throw new BadRequestException("Vaqt turi noto'g'ri");
  }

  if (kind === 'until') {
    if (!end) throw new BadRequestException('«… gacha» uchun soat kiriting');
    return { at: businessDayStartUtc(end), end, kind };
  }
  if (!at) return { at: null, end: null, kind: null };

  if (kind === 'day') {
    return { at: businessDayStartUtc(at), end: businessDayEndUtc(at), kind };
  }
  if (kind === 'range') {
    if (!end || end.getTime() <= at.getTime()) {
      throw new BadRequestException(
        'Oraliqning oxiri boshidan keyin bo‘lishi kerak',
      );
    }
    // «22:00 – 01:00» bitta reys kuni: chegara 00:00 emas, 04:00.
    if (routeDayKey(end) !== routeDayKey(at)) {
      throw new BadRequestException('Oraliq bitta kun ichida bo‘lishi kerak');
    }
    return { at, end, kind };
  }
  return { at, end: null, kind: 'exact' };
}

/** Saqlanadigan uchta ustun — `pickup` yoki `delivery` uchun. */
export function windowColumns(
  leg: 'pickup' | 'delivery',
  w: TimeWindow,
): Record<string, Date | string | null> {
  return leg === 'pickup'
    ? { pickupScheduledAt: w.at, pickupWindowEnd: w.end, pickupWindowKind: w.kind }
    : {
        deliveryScheduledAt: w.at,
        deliveryWindowEnd: w.end,
        deliveryWindowKind: w.kind,
      };
}

/** Buyurtmadagi oraliq — `leg` bo'yicha. */
export function orderWindow(
  o: {
    pickupScheduledAt?: DateInput;
    pickupWindowEnd?: DateInput;
    pickupWindowKind?: string | null;
    deliveryScheduledAt?: DateInput;
    deliveryWindowEnd?: DateInput;
    deliveryWindowKind?: string | null;
  },
  leg: 'pickup' | 'delivery',
): TimeWindow {
  const raw =
    leg === 'pickup'
      ? [o.pickupScheduledAt, o.pickupWindowEnd, o.pickupWindowKind]
      : [o.deliveryScheduledAt, o.deliveryWindowEnd, o.deliveryWindowKind];
  const at = toDate(raw[0] as DateInput);
  const kind = isTimeWindowKind(raw[2]) ? raw[2] : at ? 'exact' : null;
  return { at, end: toDate(raw[1] as DateInput), kind };
}

/**
 * Javobdagi ixcham shakl — kartalar (`scheduledAt` yonida) uchun.
 * Ilova `time-window.ts` bilan o'qiydi.
 */
export function windowWire(w: TimeWindow): {
  windowEnd: string | null;
  windowKind: TimeWindowKind | null;
} {
  return { windowEnd: w.end?.toISOString() ?? null, windowKind: w.kind };
}

/**
 * KECHIKISH CHEGARASI — shundan keyin bajarilgani «kechikdi». Kechikishni
 * hisoblaydigan HAR joy (logistika, hisobot, tahlil) shuni ishlatadi.
 */
export function windowDeadline(w: TimeWindow): Date | null {
  if (!w.at) return null;
  if (w.kind !== 'exact' && w.kind !== null && w.end) return w.end;
  return new Date(w.at.getTime() + EXACT_TIME_GRACE_MINUTES * 60_000);
}

/** Aniq vaqtda hozirgi 15 daqiqalik qadam ham tanlanadi (14:07 da — 14:00). */
const PAST_EXACT_SLACK_MS = 15 * 60_000;
/** So'rov kechikishi — forma bosilgan va server qabul qilgan payt orasi. */
const PAST_REQUEST_SLACK_MS = 60_000;

/**
 * O'TIB KETGAN vaqtni yangi kelishuv qilib bo'lmaydi: oraliq / «… gacha» /
 * «kun davomida» oxiri, aniq vaqt esa o'z qadami o'tgan bo'lsa — rad.
 * Faqat qiymat O'ZGARGANDA (`previous` bilan teng bo'lsa jim): kechikkan
 * buyurtmaning boshqa maydonini saqlash eski vaqt tufayli yiqilmasin.
 * Mijoz qoidasi bilan bir xil — `modules/orders/utils/time-window.ts`.
 */
export function assertWindowNotPast(
  w: TimeWindow,
  previous: TimeWindow | null = null,
  now: Date = new Date(),
): void {
  if (!w.at) return;
  const same =
    previous &&
    previous.kind === w.kind &&
    previous.at?.getTime() === w.at.getTime() &&
    (previous.end?.getTime() ?? null) === (w.end?.getTime() ?? null);
  if (same) return;
  const limit =
    w.kind === 'exact' || w.kind === null || !w.end
      ? w.at.getTime() + PAST_EXACT_SLACK_MS
      : w.end.getTime();
  if (limit + PAST_REQUEST_SLACK_MS <= now.getTime()) {
    throw new BadRequestException(
      "Bu vaqt o'tib ketgan — keyingi vaqtni tanlang",
    );
  }
}

/** `windowDeadline` ning SQL aksi. Ustunlar — to'liq nomi bilan (`o.x`). */
export function windowDeadlineSql(atCol: string, endCol: string): string {
  return `COALESCE(${endCol}, ${atCol} + interval '${EXACT_TIME_GRACE_MINUTES} minutes')`;
}

/** `windowDeadlineSql` — jadval aliasi va `leg` bo'yicha (tartib uchun). */
export function windowDeadlineSqlFor(
  alias: string,
  leg: 'pickup' | 'delivery',
): string {
  return windowDeadlineSql(
    `${alias}.${leg}_scheduled_at`,
    `${alias}.${leg}_window_end`,
  );
}

/**
 * «… qoldi» eslatmasi qaysi paytga. «Kun davomida» da YO'Q — boshi yarim
 * tun, ya'ni eslatma kechasi 23:00 da kelardi; «… gacha» da — oxiri (shu
 * vaqtgacha ulgurish kerak).
 */
export function reminderAnchor(w: TimeWindow): Date | null {
  if (!w.at) return null;
  if (w.kind === 'day') return null;
  if (w.kind === 'until') return w.end;
  return w.at;
}

const UZ_MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];
const RU_MONTHS = [
  'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayWord(d: Date, now: Date | null, lang: 'uz' | 'ru' | 'en'): string {
  const key = businessDayKeyOf(d);
  if (now && key === businessDayKeyOf(now)) return lang === 'ru' ? 'Сегодня' : lang === 'en' ? 'Today' : 'Bugun';
  if (now && key === businessDayKeyOf(new Date(now.getTime() + 86_400_000))) {
    return lang === 'ru' ? 'Завтра' : lang === 'en' ? 'Tomorrow' : 'Ertaga';
  }
  const [, m, day] = key.split('-').map(Number);
  return lang === 'ru'
    ? `${day} ${RU_MONTHS[m - 1]}`
    : lang === 'en'
      ? `${EN_MONTHS[m - 1]} ${day}`
      : `${day}-${UZ_MONTHS[m - 1]}`;
}

/**
 * Odam o'qiydigan matn — mijoz AYTGANIDEK: «Bugun, 14:00–17:00», «Ertaga,
 * kun davomida», «12-iyul, 14:00 gacha», «Bugun 21:00». Telegram, push va
 * AI shu matnni oladi; ilova o'z tilida `time-window.ts` dan chizadi.
 * `now = null` — har doim sana bilan (tarix yozuvida «Bugun» eskirardi).
 */
export function timeWindowLabel(
  w: TimeWindow,
  lang: 'uz' | 'ru' | 'en' = 'uz',
  now: Date | null = new Date(),
): string | null {
  if (!w.at) return null;
  const day = dayWord(w.kind === 'until' && w.end ? w.end : w.at, now, lang);
  if (w.kind === 'day') {
    return lang === 'ru' ? `${day}, в течение дня` : lang === 'en' ? `${day}, any time` : `${day}, kun davomida`;
  }
  if (w.kind === 'until' && w.end) {
    return lang === 'ru'
      ? `${day}, до ${businessTime(w.end)}`
      : lang === 'en'
        ? `${day}, by ${businessTime(w.end)}`
        : `${day}, ${businessTime(w.end)} gacha`;
  }
  if (w.kind === 'range' && w.end) {
    return `${day}, ${businessTime(w.at)}–${businessTime(w.end)}`;
  }
  return `${day} ${businessTime(w.at)}`;
}

/**
 * Reys KUNI bo'yicha bo'lim (haydovchi ro'yxati, «Optimal tartib», reys
 * taxmini). Reys — BITTA kunning rejasi: ertangi buyurtma bugungi zanjirga
 * qo'shilsa unga kechasi «~01:11 yetib borasiz» chiqardi. Kelishilgan vaqti
 * o'tgan (kecha va undan oldin) buyurtma BUGUNGA — kechikkan, birinchi
 * navbatdagi ish. Vaqtsiz — alohida, reysga kirmaydi (mijoz bilan
 * kelishilmagan narsani rejalashtirib bo'lmaydi). Web/mobil aksi:
 * `frontend/src/modules/orders/utils/route-day.ts` (guard solishtiradi).
 */
export type RouteDay = 'today' | 'tomorrow' | 'later' | 'unscheduled';

/**
 * Reys kuni 00:00 da emas, 04:00 da almashadi: kechqurun kelishilgan «01:00»
 * shu kechaning ishi, ertangi reys emas. Faqat reys va taqsimlash uchun —
 * hisobot, kassa va maosh kuni o'zgarmaydi. Qotirilgan: tungi smena yo'q.
 */
export const ROUTE_DAY_START_MINUTES = 4 * 60;

export function routeDayKey(at: Date): string {
  return businessDayKeyOf(new Date(at.getTime() - ROUTE_DAY_START_MINUTES * 60_000));
}

export function routeDayOf(w: TimeWindow, now: Date = new Date()): RouteDay {
  if (!w.at) return 'unscheduled';
  // «Kun davomida» va «… gacha» ning boshi 00:00 — bu SOAT emas, kun belgisi.
  const day = w.kind === 'day' || w.kind === 'until' ? businessDayKeyOf(w.at) : routeDayKey(w.at);
  const today = routeDayKey(now);
  if (day <= today) return 'today';
  const tomorrow = routeDayKey(new Date(now.getTime() + 24 * 3600_000));
  return day === tomorrow ? 'tomorrow' : 'later';
}

/**
 * Haydovchi yangi vaqt yozganda bugungi reysdan chiqadimi.
 * `today` / kechikkan — reysda qoladi; ertaga / keyinroq — chiqadi
 * (haydovchida qoladi, faqat bugungi ro‘yxatdan).
 */
export function leavesTodayRoute(w: TimeWindow, now: Date = new Date()): boolean {
  const day = routeDayOf(w, now);
  return day === 'tomorrow' || day === 'later';
}
