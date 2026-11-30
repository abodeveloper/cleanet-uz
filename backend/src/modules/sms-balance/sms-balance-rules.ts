/**
 * Korxona SMS balansi — sof qoidalar (pul hisobi BITTA joyda).
 *
 * Balans reklama (aksiya/yangilik) SMS'i uchun: korxona oldindan to'laydi,
 * har yuborishda avval taxminiy summa BAND qilinadi (`reserve`), keyin
 * Eskiz'ning haqiqiy narxi bilan yakunlanadi (`settle`) — farq qaytadi.
 * Shu bilan Eskiz qaysi SMS uchun haq olishidan qat'i nazar korxona
 * haqiqatda yechilgan pul + ustamani to'laydi.
 */
export type SmsBalanceConfig = {
  markupPct: number;
  topupMin: number;
  serviceReserve: number;
  topupEnabled: boolean;
  /** Taxmin uchun bir qism narxi (Eskiz, so'm). */
  partPrice?: number;
};

/**
 * Korxona SMS hisobi rejimi (`companies.sms_billing`, 2026-11-30):
 * - `included` — xizmat SMS'i Cleanet hisobidan (oylik chegara bilan), aksiya
 *   SMS'i balansdan platforma ustamasi bilan;
 * - `at_cost` — HAMMA SMS balansdan Eskiz tannarxida (ustama 0), chegara yo'q.
 */
export type SmsBilling = 'included' | 'at_cost';

export function smsBillingOf(value: unknown): SmsBilling {
  return value === 'at_cost' ? 'at_cost' : 'included';
}

/** Korxonaga amaldagi ustama: tannarx rejimida 0. */
export function markupFor(billing: SmsBilling, platformPct: number): number {
  return billing === 'at_cost' ? 0 : Math.max(0, platformPct);
}

/** Xizmat SMS'ining narxi shu muddatdan keyin aniqlanmasa — taxmin qoladi. */
export const SERVICE_SMS_SETTLE_GIVEUP_HOURS = 72;

/**
 * `status_by_id` javobi → bitta SMS narxi. Hujjatdagi shakl: `data.status`,
 * `data.total_price` (yoki `data.price` × `data.parts_count`). Narx faqat
 * YAKUNIY holatda olinadi (yetdi / yetmadi) — oraliqda (navbatda, ketdi)
 * Eskiz narxi hali 0 bo'lishi mumkin. 0 — «hali ma'lum emas» (hujjat namunasida
 * DELIVERED bilan 0 bor): 0 ni narx deb olsak band qilingan pul to'liq qaytib,
 * SMS'ni platforma to'lardi. `null` — hali emas yoki tanilmadi.
 */
export function parseSmsPrice(raw: unknown): number | null {
  const data = (raw as { data?: Record<string, unknown> } | null)?.data;
  if (!data || typeof data !== 'object') return null;
  const status = String(data.status ?? '')
    .trim()
    .toUpperCase();
  const final = FINAL_SMS_STATUSES.has(status);
  if (!final) return null;
  const total = Number(data.total_price);
  if (data.total_price != null && Number.isFinite(total) && total > 0)
    return total;
  const price = Number(data.price);
  const parts = Number(data.parts_count);
  if (
    Number.isFinite(price) &&
    price > 0 &&
    Number.isFinite(parts) &&
    parts > 0
  ) {
    return price * parts;
  }
  return null;
}

const FINAL_SMS_STATUSES = new Set([
  'DELIVRD',
  'DELIVERED',
  'PARTDELIVERED',
  'UNDELIV',
  'UNDELIVERED',
  'UNDELIVERABLE',
  'EXPIRED',
  'REJECTD',
  'REJECTED',
  'DELETED',
  'FAILED',
]);

/**
 * Tannarx rejimidagi korxona balansi shundan kam bo'lsa rahbarga ogohlantirish
 * (≈ 50 ta bir qismli SMS). Frontend kartasi ham shu qiymatni oladi (`lowThreshold`).
 */
export const SMS_BALANCE_LOW = 20_000;

/**
 * Rahbarga qaysi ogohlantirish: `empty` — bugun SMS balans yetmay ketmagan
 * (`no_balance`), `low` — balans `SMS_BALANCE_LOW` dan kam. Kuniga bittadan.
 */
export function companyBalanceAlert(input: {
  balance: number;
  noBalanceToday: number;
}): 'empty' | 'low' | null {
  if (input.noBalanceToday > 0) return 'empty';
  if (input.balance < SMS_BALANCE_LOW) return 'low';
  return null;
}

/**
 * Eskiz hisobi yetarlimi: tannarx rejimidagi korxonalar oldindan to'lagan pul
 * (ularning balanslari jami) + kirish kodlari zaxirasi Eskiz'da turishi kerak —
 * aks holda korxona to'lagan SMS Eskiz'da pul yo'qligidan ketmaydi.
 * Natija — yetishmayotgan summa (0 — yetarli).
 */
export function eskizShortfall(input: {
  eskiz: number;
  reserve: number;
  atCostTotal: number;
}): number {
  const need = Math.max(0, input.reserve) + Math.max(0, input.atCostTotal);
  return Math.max(0, Math.round(need - input.eskiz));
}

/** Ustamani qo'shib yaxlitlash (so'm, butun). */
export function withMarkup(eskizAmount: number, markupPct: number): number {
  const base = Math.max(0, Number(eskizAmount) || 0);
  return Math.round(base * (1 + Math.max(0, markupPct) / 100));
}

/** Taxminiy narx: qismlar × bir qism narxi (Eskiz) + ustama. */
export function estimatePromoCost(input: {
  parts: number;
  eskizPartPrice: number;
  markupPct: number;
}): number {
  const parts = Math.max(0, Math.floor(input.parts));
  return withMarkup(parts * Math.max(0, input.eskizPartPrice), input.markupPct);
}

export type TopupBlock =
  'disabled' | 'not_allowed' | 'cancelled' | 'too_small' | 'too_large' | null;

/** Eng ko'p bir martada (xato kiritishdan himoya). */
export const SMS_TOPUP_MAX = 50_000_000;

/** Onlayn to'ldirish mumkinmi — sabab bilan. */
export function topupBlock(input: {
  amount: number;
  config: SmsBalanceConfig;
  smsAllowed: boolean;
  contractCancelled: boolean;
}): TopupBlock {
  if (!input.config.topupEnabled) return 'disabled';
  if (input.contractCancelled) return 'cancelled';
  if (!input.smsAllowed) return 'not_allowed';
  if (!(input.amount >= input.config.topupMin)) return 'too_small';
  if (input.amount > SMS_TOPUP_MAX) return 'too_large';
  return null;
}

/** Band qilish mumkinmi: balans yetadimi (manfiyga tushmaydi). */
export function canReserve(balance: number, amount: number): boolean {
  return amount > 0 && balance >= amount;
}

/**
 * Yakunlash yozuvi: band − haqiqiy (ustama bilan). Musbat — qaytim,
 * manfiy — qo'shimcha yechim (taxmin past chiqqan). 0 — yozuv kerak emas.
 */
export function settleDelta(
  reserved: number,
  actualWithMarkup: number,
): number {
  return Math.round(Math.max(0, reserved) - Math.max(0, actualWithMarkup));
}

export function money(value: string | number | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
