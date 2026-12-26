import { businessHour } from '../../common/utils/business-time.util';
import {
  COMPANY_TIMINGS,
  COMPANY_TIMING_DEFAULTS,
  COMPANY_TIMING_LIMITS,
} from '../../common/settings/timing-rules';
import { inboxWaitingSql } from './request-inbox';

/**
 * Suhbatda KIM jim qoldi — SOF qoidalar (egasi, 2026-12-26).
 *
 *  - BIZ qarzdormiz (mijoz javob yoki qo'ng'iroq kutyapti) → murojaat o'zi
 *    yopilmaydi, operatorga eslatiladi. Ilgari operator 3 kun yozmasa ham
 *    «mijoz javob bermadi» deb yopilardi.
 *  - MIJOZ jim → kunduzi bitta iliq xabar, yana jim bo'lsa korxona
 *    belgilagan kundan (standart 3) keyin jimgina yopiladi (`SILENT_REASON`).
 *
 * Rad etilgan: «javob bermasangiz murojaatingiz yopiladi» degan ogohlantirish —
 * u texnik yordam uchun, xaridorni esa sovitadi.
 */
export const SILENT_REASON = 'silent';

/** Korxonaning «necha kun kutiladi» si; bitta so'rov hamma korxona uchun. */
export function leadSilentDaysSql(co = 'co'): string {
  const code = COMPANY_TIMINGS.LEAD_SILENT_DAYS;
  const { min, max } = COMPANY_TIMING_LIMITS[code];
  return `(CASE WHEN jsonb_typeof(${co}.timing_rules->'${code}') = 'number'
    THEN LEAST(${max}, GREATEST(${min}, round((${co}.timing_rules->>'${code}')::numeric)))::int
    ELSE ${COMPANY_TIMING_DEFAULTS[code]} END)`;
}

const NEVER = `'-infinity'::timestamptz`;

/**
 * Mijoz qachondan beri BIZDAN kutyapti (`null` — kutmayapti). «Javob kutmoqda»
 * (`inboxWaitingSql`) dan farqi: natija yozilgan bo'lsa (qo'ng'iroq qilindi,
 * ko'tarmadi) — navbat mijozda; Instagram'da raqamini yozib, qo'ng'iroq
 * kutayotgan odam esa — bizda (AI unga «operator qo'ng'iroq qiladi» degan).
 */
export function leadOwedSql(r = 'r'): string {
  const ws = inboxWaitingSql(r);
  return `(COALESCE(
    CASE WHEN ${r}.source <> 'outreach'
          AND ${ws} > COALESCE(${r}.handled_at, ${NEVER}) THEN ${ws} END,
    CASE WHEN ${r}.source = 'instagram' AND ${r}.customer_phone IS NOT NULL
          AND ${r}.first_contact_at IS NULL AND ${r}.handled_at IS NULL
      THEN (SELECT MIN(pm.sent_at) FROM instagram_messages pm
             WHERE pm.request_id = ${r}.id AND pm.direction = 'in'
               AND regexp_replace(COALESCE(pm.text, ''), '\\D', '', 'g')
                   LIKE '%' || right(regexp_replace(${r}.customer_phone, '\\D', '', 'g'), 9) || '%') END))`;
}

/**
 * Va'da qilingan qayta qo'ng'iroq vaqti o'tdi, undan keyin hech kim natija
 * ham, javob ham yozmagan — bu ham bizning qarzimiz.
 */
export function callbackOwedSql(r = 'r'): string {
  const human = (table: string) =>
    `EXISTS (SELECT 1 FROM ${table} hm WHERE hm.request_id = ${r}.id
       AND hm.direction = 'out' AND NOT hm.by_ai AND hm.sent_at >= ${r}.callback_at)`;
  return `(${r}.callback_at IS NOT NULL AND ${r}.source <> 'outreach'
    AND COALESCE(${r}.handled_at, ${NEVER}) < ${r}.callback_at
    AND NOT ${human('instagram_messages')}
    AND NOT ${human('telegram_chat_messages')})`;
}

/**
 * Oxirgi harakat: murojaat o'zgargani yoki ikkala kanaldagi oxirgi xabar.
 * Ilgari Telegram xabari sanalmasdi — bugun yozgan mijozning uch kun oldin
 * ochilgan murojaati yopilib qolishi mumkin edi.
 */
export function leadLastTouchSql(r = 'r'): string {
  return `GREATEST(${r}.updated_at, ${r}.created_at,
    (SELECT MAX(im.sent_at) FROM instagram_messages im WHERE im.request_id = ${r}.id),
    (SELECT MAX(tm.sent_at) FROM telegram_chat_messages tm
      WHERE tm.company_id = ${r}.company_id
        AND (tm.request_id = ${r}.id OR tm.chat_id = ${r}.chat_id)))`;
}

/** Kunduzi: shu soatlarda (Toshkent) mijozga o'zimiz yozamiz. */
export const NUDGE_FROM_HOUR = 9;
export const NUDGE_TO_HOUR = 20;
/** Shuncha jimlikdan keyin — «ertasi kuni», lekin 24 soatdan oldin. */
const NUDGE_AFTER_HOURS = 20;
/** Instagram mijoz xabaridan 24 soat o'tgach avtomatik yozishni taqiqlaydi. */
const NUDGE_BEFORE_HOURS = 23.5;
/** Eng qisqa jimlik: ertalabki xabarga o'sha kuni kechqurun. */
const NUDGE_MIN_HOURS = 9;

/**
 * Eslatma payti keldimi. Odatda 20 soatdan keyin; agar u tunga tushib, ertalabgi
 * birinchi soat 24 soatdan oshib ketsa — shu kunning oxirgi soatida.
 */
export function nudgeDue(lastIn: Date, now: Date): boolean {
  const hour = businessHour(now);
  if (hour < NUDGE_FROM_HOUR || hour >= NUDGE_TO_HOUR) return false;
  const age = (now.getTime() - lastIn.getTime()) / 3_600_000;
  if (age < NUDGE_MIN_HOURS || age >= NUDGE_BEFORE_HOURS) return false;
  if (age >= NUDGE_AFTER_HOURS) return true;
  const minutes = now.getUTCMinutes() / 60;
  const toMorning = 24 - hour - minutes + NUDGE_FROM_HOUR;
  return hour === NUDGE_TO_HOUR - 1 && age + toMorning >= NUDGE_BEFORE_HOURS;
}

/** Nomzodlar oralig'i (SQL) — `nudgeDue` aniqlashtiradi. */
export const NUDGE_WINDOW_HOURS = {
  min: NUDGE_MIN_HOURS,
  max: NUDGE_BEFORE_HOURS,
} as const;

/** «Kerak emas», «boshqa joyga berdim», «yozmang» — unga eslatma yuborilmaydi. */
const REFUSED_RE =
  /kerak\s*(emas|mas)|kere\s*mas|keremas|xohlamay|hohlamay|bekor|voz\s*kech|boshqa\s+(joy|kompaniya|firma)|yozma(ng|slik)|bezovta|yo['‘’`]?q\s*,?\s*rahmat|topshirib\s*bo|yuvdirib\s*bo|керак\s*эмас|керакмас|хохламай|бекор|бошқа\s+жой|ёзманг|не\s+(надо|нужно|пишите|беспокой)|уже\s+(не|сдал|нашл|почист)|отмен|передумал|спам|spam/iu;
export const refusedIn = (texts: string[]): boolean =>
  texts.some((t) => REFUSED_RE.test(t));

export type NudgeInput = {
  lang: 'uz' | 'ru';
  /** Mijoz so'ragan buyumlar, javob tilida: «gilam», «divan». */
  items: string[];
  /** Hammasi faqat uyda yuviladi — olib ketish va'da qilinmaydi. */
  onSite: boolean;
  /** Olib ketish (yoki yuvuvchi kelishi) bepul — korxona yozgan bo'lsa. */
  free: boolean;
  /** Manzilini aytgan — endi kun so'raladi. */
  hasAddress: boolean;
};

/** Eslatma matni: qisqa, bitta savol va bitta oson qadam. */
export function nudgeText(n: NudgeInput): string {
  if (n.lang === 'ru') {
    const what = n.items.slice(0, 2).join(' и ');
    const ask = n.hasAddress ? 'Напишите удобный день' : 'Напишите адрес';
    const act = n.onSite
      ? `и мойщик приедет к вам домой${n.free ? ', выезд бесплатный' : ''}`
      : `и мы сами заберём, почистим и привезём обратно${n.free ? ', вывоз и доставка бесплатные' : ''}`;
    return `Здравствуйте! Вы спрашивали про чистку: ${what}. Уже решили? ${ask}, ${act}.`;
  }
  const joined = n.items.slice(0, 2).join(' va ');
  const what = joined.charAt(0).toUpperCase() + joined.slice(1);
  const ask = n.hasAddress
    ? 'Qaysi kun qulayligini yozsangiz'
    : 'Manzilingizni yozsangiz';
  const act = n.onSite
    ? `yuvuvchimiz uyingizga boradi${n.free ? ', kelishi bepul' : ''}`
    : `o‘zimiz kelib olib ketamiz va tozalab qaytarib beramiz${n.free ? ', olib ketish va yetkazish bepul' : ''}`;
  return `Assalomu alaykum! ${what} yuvdirish bo‘yicha qaror qildingizmi? ${ask}, ${act}.`;
}
