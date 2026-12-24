import type { GiftReason, GiveGiftInput } from './index';

/**
 * «Sovg'a berish» oynasining sof qoidalari. Server ham tekshiradi
 * (`giftInputError`) — bu yerda xato saqlashdan OLDIN maydon ostida chiqadi.
 */
export const GIFT_REASONS: GiftReason[] = ['unhappy', 'late', 'damaged', 'loyal', 'other'];
/** Kalendar oyi; `0` — muddatsiz. Gilam yiliga 1–2 marta yuviladi, shuning uchun 6 oy tayyor turadi (rahbar 2026-12-24). */
export const GIFT_TERMS = [1, 3, 6, 12, 0] as const;
export type GiftTerm = (typeof GIFT_TERMS)[number];
export const GIFT_AMOUNT = { min: 1_000, max: 500_000 } as const;
export const GIFT_AMOUNT_PRESETS = [10_000, 20_000, 30_000, 50_000];

export type GiftDraft = {
  /** Tanlanmagan holda ochiladi: tayyor turgan «Norozi bo'ldi» sodiq mijozga ham uzr so'rab yuborardi. */
  reason: GiftReason | null;
  /** `code` — shaxsiy promokod: serverda kodi bor chegirma. */
  kind: 'discount' | 'code' | 'bonus';
  rewardType: 'percent' | 'amount';
  value: string;
  term: GiftTerm;
  orderId: string;
  note: string;
  notify: boolean;
};

export type GiftField = 'reason' | 'value';

/** Tez tugmalar: chegaradan oshmaydi; chegaraning o'zi 50% gacha bo'lsa oxirida turadi. */
export function giftPercentPresets(max: number): number[] {
  const list = [5, 10, 15, 20, 30].filter((v) => v <= max);
  if (max > 0 && max <= 50 && !list.includes(max)) list.push(max);
  return list;
}

/** Boshlang'ich foiz — 20%, chegara pastroq bo'lsa chegaraning o'zi. */
export const giftDefaultPercent = (max: number) => String(Math.min(20, max));

export const giftIsPercent = (d: Pick<GiftDraft, 'kind' | 'rewardType'>) => d.kind !== 'bonus' && d.rewardType === 'percent';

export const giftValue = (d: Pick<GiftDraft, 'value'>) => Math.round(Number(d.value) || 0);

/** Birinchi xato: qaysi maydon va qaysi matn (`bonus.gift.errors.*`). */
export function giftDraftError(d: GiftDraft, maxPercent: number): { field: GiftField; key: string } | null {
  if (!d.reason) return { field: 'reason', key: 'reason' };
  const n = giftValue(d);
  if (n <= 0) return { field: 'value', key: 'value' };
  if (giftIsPercent(d)) return n > maxPercent ? { field: 'value', key: 'percent' } : null;
  return n < GIFT_AMOUNT.min || n > GIFT_AMOUNT.max ? { field: 'value', key: 'amount' } : null;
}

/** `code` — oynada ko'ringan kodning o'zi: mijozga boshqasi ketib qolmasin. */
export function giftInput(d: GiftDraft & { reason: GiftReason }, code?: string): GiveGiftInput {
  const discount = d.kind !== 'bonus';
  return {
    kind: discount ? 'discount' : 'bonus',
    code: d.kind === 'code' ? code : undefined,
    reason: d.reason,
    rewardType: discount ? d.rewardType : undefined,
    value: giftValue(d),
    validMonths: discount && d.term ? d.term : undefined,
    noExpiry: discount && !d.term ? true : undefined,
    orderId: d.orderId || undefined,
    note: d.note.trim() || undefined,
    notify: d.notify,
  };
}

/**
 * Bonus qayerga ketadi: avval ochiq buyurtmalarga (server
 * `applyBonusToOpenOrders` bilan bir tartib), qolgani balansda turadi.
 */
export function giftBonusSplit(
  amount: number,
  available: number,
  openOrders: { orderNumber: number; amount: number }[],
): { used: { orderNumber: number; amount: number }[]; balance: number } {
  let left = available + Math.max(0, amount);
  const used: { orderNumber: number; amount: number }[] = [];
  for (const o of openOrders) {
    const take = Math.min(left, o.amount);
    if (take <= 0) continue;
    used.push({ orderNumber: o.orderNumber, amount: take });
    left -= take;
  }
  return { used, balance: left };
}

/**
 * Chegirma qaysi kungacha — server `giftExpiresAt` bilan bir qoida: Toshkent
 * kalendar oyi, kunning oxirigacha. `null` — muddatsiz.
 */
export function giftUntil(term: GiftTerm, now: number): string | null {
  if (!term) return null;
  const local = new Date(now + 5 * 3_600_000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth() + term;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(local.getUTCDate(), last), 23, 59, 59) - 5 * 3_600_000).toISOString();
}
