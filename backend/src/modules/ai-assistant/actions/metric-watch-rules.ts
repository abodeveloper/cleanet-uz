import { toLatin } from '../../driver-tracking/geo-place-rules';
import type { BusinessDay } from '../analytics/business-stats-rules';

/**
 * KO'RSATKICH KUZATUVI — «bugungi tushum 1 mln dan kam bo'lsa ayt». Sof.
 *
 * Qoidalar (2026-11-14, E bosqichi):
 * - Faqat KUNLIK oddiy son/summa (`business_day_stats` bilan bir manba —
 *   «Tahlil» sahifasi ham shu raqamni ko'rsatadi). Foiz yo'q: kichik
 *   namunada yolg'on gapiradi.
 * - «Kam bo'lsa» kun BOSHIDA doim rost (00:01 da tushum 0) — shuning uchun
 *   u BITTA vaqtda tekshiriladi (xodim aytgan soat yoki 20:00). «Oshsa» —
 *   kun davomida, birinchi kesib o'tganda.
 * - Chegara raqami xodimning O'Z so'zidan («1 mln», «500 ming», «20 ta») —
 *   model emas: «1 mln» ni 1 deb o'qish eng ehtimolli jim xato.
 * - Bir martalik (bugun) yoki har kuni (ko'pi bilan 30 kun); bitta odamda
 *   bitta ko'rsatkichga bitta ochiq kuzatuv (yangisi eskisini almashtiradi);
 *   chatdan to'xtatiladi.
 */

export const METRIC_KEYS = [
  'revenue',
  'expenses',
  'orders_created',
  'orders_completed',
  'orders_cancelled',
  'items_washed',
  'rewash_items',
  'new_customers',
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];
export type MetricDirection = 'below' | 'above';

/** Pul ko'rsatkichlari — faqat pul sohasini ko'radigan rolga (rahbar). */
export const MONEY_METRICS: ReadonlySet<MetricKey> = new Set([
  'revenue',
  'expenses',
]);

export const METRIC_FIELD: Record<MetricKey, keyof BusinessDay> = {
  revenue: 'revenue',
  expenses: 'expenses',
  orders_created: 'ordersCreated',
  orders_completed: 'ordersCompleted',
  orders_cancelled: 'ordersCancelled',
  items_washed: 'itemsWashed',
  rewash_items: 'rewashItems',
  new_customers: 'newCustomers',
};

/** Prompt va xabar uchun o'zbekcha nom (ekranda — tarjima kaliti). */
export const METRIC_LABEL_UZ: Record<MetricKey, string> = {
  revenue: 'Bugungi tushum',
  expenses: 'Bugungi chiqim',
  orders_created: 'Bugun ochilgan buyurtmalar',
  orders_completed: 'Bugun yopilgan buyurtmalar',
  orders_cancelled: 'Bugun bekor qilingan buyurtmalar',
  items_washed: 'Bugun yuvilgan buyumlar',
  rewash_items: 'Bugun qayta yuvishga qaytgan buyumlar',
  new_customers: 'Bugungi yangi mijozlar',
};

/** «Kam bo'lsa» tekshiruvining standart vaqti — kartada aytiladi. */
export const METRIC_DEFAULT_CHECK_MINUTE = 20 * 60;
/** «Har kuni» kuzatuvi shuncha kundan keyin o'zi tugaydi. */
export const METRIC_WATCH_MAX_DAYS = 30;

/** Ko'rsatkich nomi — aniqrog'i birinchi («yangi mijoz» «buyurtma» dan oldin). */
const METRIC_PATTERNS: Array<[MetricKey, RegExp]> = [
  ['revenue', /tushum|daromad|kirim|выручк|доход|revenue|income/],
  ['expenses', /chiqim|xarajat|расход|затрат|expense/],
  ['new_customers', /yangi mijoz|новы\S* клиент|new customer/],
  ['rewash_items', /qayta yuv|перемыв|повторн\S* стирк|rewash/],
  ['orders_cancelled', /bekor|отмен|cancel/],
  [
    'items_washed',
    /yuvilgan (buyum|gilam)|buyum.{0,20}yuvil|gilam.{0,20}yuvil|постиран|washed item|items washed/,
  ],
  [
    'orders_completed',
    /(yopilgan|yakunlangan|topshirilgan|tugagan) buyurtma|buyurtma.{0,20}(yopil|yakunlan|topshiril)|закрыт\S* заказ|completed order|orders completed/,
  ],
  ['orders_created', /buyurtma|заказ|order/],
];

/** «Kam» birinchi: «oshmasa» ham «kam» degani. */
const BELOW =
  /kam\b|kamroq|kam bo|past\b|pastroq|tushib ket|tushsa|tushganda|kamaysa|oshmasa|yetmasa|yetmay|меньше|ниже|не достигн|below|less than|under\b|fewer/;
const ABOVE =
  /ko[‘'`’]?p\b|ko[‘'`’]?proq|oshsa|oshganda|yetsa|yetganda|yetib bor|oshib ket|ortiq|ortsa|yuqori|dan baland|больше|выше|превыс|above|more than|over\b|exceed/;
const DAILY =
  /har kun|har kuni|kunda bir|kundalik|ежедневн|каждый день|every day|daily/;

/** «Bo'lsa ayt / xabar ber» — kuzatuv so'rovi. */
const NOTIFY =
  /ayt(?:ing|gin)?\b|aytib|xabar ber|xabar qil|ogohlantir|eslat|bildir|сообщ|уведом|дай знать|скажи|notify|let me know|alert|tell me/;

/** Kuzatuvni to'xtatish so'rovi. */
export const METRIC_STOP_INTENT =
  /(kuzat\S*|ogohlantirish\S*|наблюден\S*|отслежива\S*|watch\S*|alert\S*).{0,30}(to[‘'`’]?xtat|bekor|o[‘'`’]?chir|olib tashla|отмен|останов|выключ|stop|cancel|remove)|(to[‘'`’]?xtat|bekor qil|o[‘'`’]?chir|отмен|stop|cancel).{0,30}(kuzat|ogohlantirish|наблюден|отслежива|watch|alert)/;

export function detectMetric(text: string): MetricKey | null {
  const lower = text.toLowerCase();
  return METRIC_PATTERNS.find(([, re]) => re.test(lower))?.[0] ?? null;
}

/**
 * Chegara raqami: «1 mln», «1,5 mln», «500 ming», «1 000 000», «20 ta».
 * Soat («18:00», «soat 18 da», «18 gacha») chegaraga olinmaydi.
 */
/** «Bir milliondan», «ikki yarim emas, besh ming» — sonning o'zi so'z bilan. */
const SPOKEN: Record<string, number> = {
  bir: 1,
  ikki: 2,
  uch: 3,
  tort: 4,
  besh: 5,
  olti: 6,
  yetti: 7,
  sakkiz: 8,
  toqqiz: 9,
  on: 10,
  yigirma: 20,
  ottiz: 30,
  qirq: 40,
  ellik: 50,
  yuz: 100,
};
const SPOKEN_RE =
  /(?<!\p{L})(bir|ikki|uch|to[‘'`’]?rt|besh|olti|yetti|sakkiz|to[‘'`’]?qqiz|o[‘'`’]?n|yigirma|o[‘'`’]?ttiz|qirq|ellik|yuz)(?=\s+(?:mln|million|mlrd|ming))/giu;

export function parseThreshold(text: string): number | null {
  const cleaned = text
    .toLowerCase()
    .replace(SPOKEN_RE, (w) => String(SPOKEN[w.replace(/[‘'`’]/g, '')] ?? w))
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/soat\s*\d{1,2}(\s*(da|gacha|ga))?/g, ' ')
    .replace(/\d{1,2}\s*(da|gacha)\b(?!\s*(ta|so))/g, ' ')
    .replace(/[#№]\s*\d+/g, ' ');
  const re =
    /(\d{1,3}(?:[ \u00a0]\d{3})+|\d+(?:[.,]\d+)?)\s*(mln|million|миллион\S*|млн|mlrd|ming|минг|тыс\S*|thousand|k\b)?/;
  const m = re.exec(cleaned);
  if (!m) return null;
  const base = Number(m[1].replace(/[ \u00a0]/g, '').replace(',', '.'));
  if (!Number.isFinite(base) || base < 0) return null;
  const unit = m[2] ?? '';
  const mult = /^(mln|million|миллион|млн)/.test(unit)
    ? 1_000_000
    : /^mlrd/.test(unit)
      ? 1_000_000_000
      : /^(ming|минг|тыс|thousand|k)/.test(unit)
        ? 1_000
        : 1;
  return Math.round(base * mult);
}

/** Tekshiruv soati: «18:00 da», «soat 18 da», «18 gacha». Daqiqa (0…1439). */
export function parseCheckMinute(text: string): number | null {
  const lower = text.toLowerCase();
  const hm = /\b(\d{1,2}):(\d{2})\b/.exec(lower);
  if (hm && Number(hm[1]) <= 23 && Number(hm[2]) <= 59) {
    return Number(hm[1]) * 60 + Number(hm[2]);
  }
  const h =
    /soat\s*(\d{1,2})\b/.exec(lower) ??
    /\b(\d{1,2})\s*(da|gacha)\b(?!\s*(ta|so))/.exec(lower) ??
    /\bв\s*(\d{1,2})\b|\bat\s*(\d{1,2})\s*(pm|am)?\b/.exec(lower);
  if (!h) return null;
  let hour = Number(h[1] ?? h[2]);
  if (/pm/.test(h[0]) && hour < 12) hour += 12;
  return hour <= 23 ? hour * 60 : null;
}

export type MetricWatchRequest = {
  metric: MetricKey;
  direction: MetricDirection;
  threshold: number | null;
  checkMinute: number | null;
  daily: boolean;
};

/**
 * Xodim so'zidan kuzatuv. `null` — bu ko'rsatkich kuzatuvi emas (nom yoki
 * yo'nalish yo'q, yoki «xabar ber» niyati yo'q).
 */
export function parseMetricWatch(message: string): MetricWatchRequest | null {
  const lower = message.toLowerCase();
  // «бугунги тушум 1 млн дан ошса айт» — lotin nusxasida.
  return readMetricWatch(lower) ?? readMetricWatch(toLatin(lower));
}

function readMetricWatch(text: string): MetricWatchRequest | null {
  if (!NOTIFY.test(text)) return null;
  const metric = detectMetric(text);
  if (!metric) return null;
  const direction: MetricDirection | null = BELOW.test(text)
    ? 'below'
    : ABOVE.test(text)
      ? 'above'
      : null;
  if (!direction) return null;
  return {
    metric,
    direction,
    threshold: parseThreshold(text),
    checkMinute: parseCheckMinute(text),
    daily: DAILY.test(text),
  };
}

/** Toshkent (UTC+5) kun ichidagi daqiqa. */
export function tashkentMinute(now: Date): number {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + 300) % 1440;
}

export function minuteText(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/**
 * Birinchi tekshiruv kuni: «kam» uchun tekshiruv soati bugun o'tgan bo'lsa —
 * ertaga (bugungi hukm allaqachon kech). «Oshsa» — doim bugundan.
 */
export function firstWatchDay(
  today: string,
  direction: MetricDirection,
  checkMinute: number | null,
  nowMinute: number,
): string {
  if (
    direction === 'below' &&
    checkMinute != null &&
    checkMinute <= nowMinute
  ) {
    return shiftDate(today, 1);
  }
  return today;
}

export function shiftDate(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type MetricVerdict = 'fire' | 'quiet' | 'wait';

/**
 * Shu tikdagi hukm: `fire` — xabar (kun belgilanadi); `quiet` — kun
 * tekshirildi, xabar yo'q (kun belgilanadi); `wait` — hali erta («oshsa»
 * kesib o'tmagan — keyingi tikda yana).
 */
export function judgeMetric(
  w: {
    direction: MetricDirection;
    threshold: number;
    checkMinute: number | null;
  },
  value: number,
  nowMinute: number,
): MetricVerdict {
  if (w.direction === 'above') return value > w.threshold ? 'fire' : 'wait';
  const at = w.checkMinute ?? METRIC_DEFAULT_CHECK_MINUTE;
  if (nowMinute < at) return 'wait';
  return value < w.threshold ? 'fire' : 'quiet';
}
