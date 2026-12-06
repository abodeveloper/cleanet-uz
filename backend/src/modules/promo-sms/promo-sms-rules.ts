/**
 * SMS xabarnoma (reklama SMS tarqatmasi) — sof qoidalar.
 *
 * Matn SERVERDA yig'iladi: «<SMS nomi>: <matn>». Rahbar
 * faqat o'rtadagi matnni yozadi. Yig'ilgan matn moderatsiyaga AYNAN shunday
 * yuboriladi va keyin AYNAN shu yuboriladi (Eskiz tasdiqlagan matndan bir
 * belgi farq qilsa rad etiladi). Hamma qism `smsPlain` dan o'tadi — bitta
 * kirill yoki «№» SMS'ni 70 belgilik qimmat tarifga o'tkazardi.
 *
 * Matnda «Rad etish» qatori YO'Q (rahbar qarori, 2026-11-29): voz kechish —
 * Kabinet «Profil» o'chirgichi yoki mijoz kartasidagi «SMS yubormaslik».
 */
import { parseSmsPrice } from '../sms-balance/sms-balance-rules';
import { smsCompanyName, smsPlain, smsSegments } from '../sms/customer-sms';

/** Ko'pi bilan 2 qism — undan uzuni qimmat va o'qilmaydi. */
export const PROMO_SMS_MAX_PARTS = 2;
export const PROMO_SMS_TEXT_MAX = 400;

/** Matnda korxona nomi (katta-kichik harfdan qat'i nazar) bormi. */
export function promoTextNamesCompany(body: string, name: string): boolean {
  const norm = (v: string) => v.toLocaleLowerCase('en').replace(/\s+/g, ' ');
  return norm(body).includes(norm(name));
}

/**
 * To'liq SMS matni yoki `null` (matn bo'sh). Hamma SMS bitta Cleanet
 * yuboruvchisidan ketadi — mijoz kim yozganini nomdan biladi, shuning uchun
 * nom MAJBURIY. Matnda nom bo'lsa (istalgan joyida — «… EcoWash Navoiy'da
 * 20% chegirma») boshiga qayta qo'yilmaydi; bo'lmasa «<nom>: <matn>».
 * Owner 2026-12-06: «korxonalar har doim ham nomini boshida yozmasligi
 * mumkin». Rejected: nomni butunlay ixtiyoriy qilish — nomsiz reklama SMS'i
 * kimdan kelgani noma'lum.
 */
export function composePromoSms(input: {
  senderName: string | null | undefined;
  text: string | null | undefined;
}): string | null {
  const body = smsPlain(input.text);
  if (!body) return null;
  const name = smsCompanyName(input.senderName);
  return promoTextNamesCompany(body, name) ? body : `${name}: ${body}`;
}

export type PromoSmsTextCheck = {
  full: string | null;
  parts: number;
  /** Sabab: matn yo'q, juda uzun yoki narx chet valyutasida. */
  problem: 'empty' | 'too_long' | 'currency' | null;
};

/**
 * Narx chet valyutasida — reklamada taqiqlangan (O'RQ-776, 16-modda: «narxlarni
 * (tariflarni) chet el valyutasida ko'rsatish»). Frontend jonli tekshiruvi
 * (`promoTextChecks`) ham shu ro'yxat bilan.
 */
export const PROMO_SMS_CURRENCY_RE =
  /\$|€|\b(usd|eur|dollar|dollor|yevro|evro|euro)\b|у\.\s?е\.|долл|евро/i;

/**
 * Qoidalar tahriri. Matni (`smsCampaigns.legal.*`) mazmunan o'zgarsa SHU sana
 * yangilanadi — rahbar qayta o'qib qabul qiladi. 2026-11-30: reklama qonuni
 * O'RQ-776 (6, 16, 21, 30, 49-moddalar) va 2026-07-15 qarori (rozilik, 18:00–09:00).
 */
export const PROMO_SMS_RULES_VERSION = '2026-11-30';

export function checkPromoSmsText(input: {
  senderName: string | null | undefined;
  text: string | null | undefined;
}): PromoSmsTextCheck {
  if (!smsPlain(input.text)) return { full: null, parts: 0, problem: 'empty' };
  const full = composePromoSms(input)!;
  const parts = smsSegments(full);
  return {
    full,
    parts,
    problem:
      parts > PROMO_SMS_MAX_PARTS
        ? 'too_long'
        : PROMO_SMS_CURRENCY_RE.test(full)
          ? 'currency'
          : null,
  };
}

/**
 * Reklama SMS'ini oladigan mijoz — `promo-sms-rules.ts` → `canReceivePromoSms`
 * ning SQL nusxasi (test ikkalasini solishtiradi): rozilik bor, voz kechmagan,
 * faol, qora ro'yxatda emas, o'zbek mobil raqami.
 */
export function promoSmsRecipientSql(alias: string): string {
  return `(${alias}.is_active = true AND ${alias}.is_blacklisted = false
    AND ${alias}.sms_opt_out = false
    AND ${alias}.promo_sms_consent_at IS NOT NULL
    AND regexp_replace(${alias}.phone_number, '\\D', '', 'g') ~ '^998[0-9]{9}$')`;
}

// ─── Yuborish ────────────────────────────────────────────────────────

/** Bitta mijozga siljuvchi 30 kunda ko'pi bilan shuncha reklama SMS'i. */
export const PROMO_SMS_MONTHLY_MAX = 2;
export const PROMO_SMS_WINDOW_DAYS = 30;
/** Bir so'rovda Eskiz'ga ko'pi bilan shuncha xabar. */
export const PROMO_SMS_BATCH = 200;
/**
 * Yakuniy hisobning ENG KECHI: yuborish tugagandan shuncha soat keyin, hatto
 * ba'zi hisobotlar kelmagan bo'lsa ham (yetkazish holatlari yig'ilsin).
 */
export const PROMO_SMS_SETTLE_AFTER_HOURS = 48;
/**
 * SMS yuborib bo'lmay (platformada o'chirilgan / sozlanmagan) shuncha soat
 * o'tsa, qolgan qatorlar `expired` — ketmaydi. Aksiya ertasi kuni yoki bir
 * haftadan keyin kelsa ma'nosi yo'q (muddat o'tgan bo'ladi).
 */
export const PROMO_SMS_STALE_HOURS = 6;

/** Eskiz qism holati → bizdagi holat. Noma'lum/oraliq — `null` (o'zgarmaydi). */
export function deliveryStatusOf(
  eskiz: string | null | undefined,
): 'delivered' | 'failed' | null {
  const s = (eskiz ?? '').trim().toUpperCase();
  if (s === 'DELIVRD' || s === 'DELIVERED' || s === 'PARTDELIVERED')
    return 'delivered';
  if (
    [
      'UNDELIV',
      'UNDELIVERED',
      'UNDELIVERABLE',
      'EXPIRED',
      'REJECTD',
      'REJECTED',
      'DELETED',
      'FAILED',
    ].includes(s)
  )
    return 'failed';
  return null;
}

/** Holatni Eskiz'dan so'rash shuncha soat davom etadi (yakuniy hisobgacha). */
export const PROMO_SMS_POLL_HOURS = PROMO_SMS_SETTLE_AFTER_HOURS;
/** Bir so'rovda ko'pi bilan shuncha sahifa (har biri 200 tagacha). */
export const PROMO_SMS_POLL_MAX_PAGES = 20;

/**
 * `get-user-messages-by-dispatch` javobi → qatorlar. Hujjatdagi shakl
 * (`get-user-messages` bilan bir): `data.result[]` da `user_sms_id`,
 * `status`; `data.current_page` / `data.last_page`. Tanilmagan javob —
 * bo'sh ro'yxat (hech narsa o'zgarmaydi).
 */
export function parseDispatchMessages(raw: unknown): {
  /**
   * `price` — shu SMS'ning Eskiz narxi (`parseSmsPrice`: `total_price` yoki
   * `price × parts_count`, faqat yakuniy holatda; 0 — «hali yo'q»), aks holda `null`.
   */
  rows: { userSmsId: string; status: string; price: number | null }[];
  hasMore: boolean;
} {
  const data = (raw as { data?: unknown } | null)?.data;
  const d = (data && typeof data === 'object' ? data : {}) as {
    result?: unknown;
    data?: unknown;
    current_page?: unknown;
    last_page?: unknown;
  };
  const list = Array.isArray(d.result)
    ? d.result
    : Array.isArray(d.data)
      ? d.data
      : Array.isArray(data)
        ? data
        : [];
  const rows = (list as Record<string, unknown>[])
    .map((r) => ({
      userSmsId: String(r?.user_sms_id ?? ''),
      status: String(r?.status ?? ''),
      price: parseSmsPrice({ data: r }),
    }))
    .filter((r) => r.userSmsId && r.status);
  const cur = Number(d.current_page);
  const last = Number(d.last_page);
  return {
    rows,
    hasMore: Number.isFinite(cur) && Number.isFinite(last) && cur < last,
  };
}

/**
 * `total-by-dispatch` javobidan reklama xarajati (so'm). Hujjatda namuna
 * yo'q — faqat TANILGAN shakl qabul qilinadi (`ad_spent` / `total_spent` /
 * `spent` / `total_price` raqam bo'lib), aks holda `null`: yakun qilinmaydi,
 * band qilingan pul joyida qoladi va xom javob saqlanadi.
 */
export function parseDispatchSpent(raw: unknown): number | null {
  const rows: unknown[] = [];
  const data = (raw as { data?: unknown } | null)?.data ?? raw;
  if (Array.isArray(data)) rows.push(...data);
  else if (data && typeof data === 'object') rows.push(data);
  if (!rows.length) return null;
  let sum = 0;
  let seen = false;
  for (const r of rows) {
    const o = r as Record<string, unknown>;
    const v = o.ad_spent ?? o.total_spent ?? o.spent ?? o.total_price;
    const n = Number(v);
    if (v === undefined || v === null || !Number.isFinite(n)) continue;
    sum += n;
    seen = true;
  }
  return seen ? Math.round(sum) : null;
}

/**
 * Reklama SMS'i yuborilmaydigan soatlar (Toshkent): 18:00 dan 09:00 gacha.
 * Prezident qarori (2026-07-15, 2026-11-01 dan kuchda): «reklama qo'ng'iroqlari
 * va xabarnomalarini telekommunikatsiya tarmoqlari (mobil aloqa) orqali soat
 * 18:00 dan 09:00 gacha tarqatish taqiqlanadi». Rejected: botning 21:00–09:00
 * soati (`BOT_QUIET_FROM_HOUR`) — 2026-11-30 gacha shu edi, 18:00–21:00 da
 * qonunni buzardi; bot (Telegram) mobil aloqa SMS'i emas, unga tegilmadi.
 */
export const PROMO_SMS_QUIET_FROM_HOUR = 18;
export const PROMO_SMS_QUIET_TO_HOUR = 9;

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Hozir (Toshkent) aksiya SMS'i yuborib bo'lmaydigan soatmi. */
export function isPromoSmsQuietHour(at: Date): boolean {
  const h = new Date(at.getTime() + TASHKENT_OFFSET_MS).getUTCHours();
  return h >= PROMO_SMS_QUIET_FROM_HOUR || h < PROMO_SMS_QUIET_TO_HOUR;
}

/** Yuborish vaqti taqiqlangan soatga tushsa — keyingi 09:00 (Toshkent). */
export function promoSmsSendTime(at: Date): Date {
  if (!isPromoSmsQuietHour(at)) return at;
  const local = new Date(at.getTime() + TASHKENT_OFFSET_MS);
  const day =
    local.getUTCHours() >= PROMO_SMS_QUIET_FROM_HOUR
      ? local.getUTCDate() + 1
      : local.getUTCDate();
  const wall = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    day,
    PROMO_SMS_QUIET_TO_HOUR,
    0,
    0,
    0,
  );
  return new Date(wall - TASHKENT_OFFSET_MS);
}

/**
 * Cleanet'ning Eskiz hisobi (barcha korxonalarga bitta) shu xabarnomani
 * qoplaydimi: boshqa ketayotgan xabarnomalarning hali yuborilmagani va shu
 * xabarnoma yechilgach kirish kodlari zaxirasi qolishi shart. `eskiz` noma'lum
 * (`null`) — qoplamaydi deb olinadi. Forma, yaratish va boshlash SHU qoida
 * (2026-12-06, egasi: «Cleanet hisobida pul bo'lmasa yubormasin, oldin
 * cheklov»). Rad etilgan: navbatga qo'yib, pul tushgach o'zi yuborish —
 * rahbar uchun chalkash, kutilmagan paytda ketib qolardi.
 */
export function eskizCoversPromo(input: {
  eskiz: number | null;
  inflightCost: number;
  cost: number;
  reserve: number;
}): boolean {
  if (input.eskiz === null) return false;
  return input.eskiz - input.inflightCost - input.cost >= input.reserve;
}

// ─── Natija: kimga ketdi ─────────────────────────────────────────────

/**
 * Natija sahifasidagi oluvchi holati (owner 2026-12-06: «aynan kimlarga
 * yuborilgani yoki yuborilmaganini topolmadim»). Rahbar tilida to'rt guruh:
 * yetdi, yetib bormadi, kutilmoqda (hisobot hali kelmagan yoki noma'lum),
 * yuborilmadi (SMS umuman ketmagan).
 */
export type PromoRecipientGroup =
  'delivered' | 'failed' | 'waiting' | 'notSent';
export const PROMO_RECIPIENT_GROUPS: readonly PromoRecipientGroup[] = [
  'delivered',
  'failed',
  'waiting',
  'notSent',
];

export function promoRecipientGroup(status: string): PromoRecipientGroup {
  if (status === 'delivered') return 'delivered';
  if (status === 'failed') return 'failed';
  if (status === 'submitted' || status === 'unknown') return 'waiting';
  return 'notSent';
}

/** SQL: holat → guruh sharti (`alias` — promo_sms_deliveries). */
export function promoRecipientGroupSql(
  group: PromoRecipientGroup,
  alias: string,
): string {
  switch (group) {
    case 'delivered':
      return `${alias}.status = 'delivered'`;
    case 'failed':
      return `${alias}.status = 'failed'`;
    case 'waiting':
      return `${alias}.status IN ('submitted','unknown')`;
    default:
      return `${alias}.status IN ('pending','skipped','rejected','expired')`;
  }
}

/**
 * Sabab kaliti — faqat yetmagan / ketmagan / noma'lum uchun. Eskiz qism
 * holati: o'chiq telefon va muddat o'tishi — `unreachable`, operator rad
 * etgani — `operator`.
 */
export function promoRecipientReason(
  status: string,
  eskizStatus: string | null,
  error: string | null,
): string | null {
  if (status === 'failed') {
    const s = (eskizStatus ?? '').trim().toUpperCase();
    return ['UNDELIV', 'UNDELIVERED', 'UNDELIVERABLE', 'EXPIRED'].includes(s)
      ? 'unreachable'
      : 'operator';
  }
  if (status === 'unknown') return 'unknown';
  if (status === 'skipped')
    return error === 'no_consent' ? 'noConsent' : 'skipped';
  if (status === 'rejected') return 'rejected';
  if (status === 'expired') return 'expired';
  if (status === 'pending') return 'pending';
  return null;
}
