/**
 * Bonus qoidalari — sof (bazasiz), shuning uchun spec bilan qotirilgan.
 * Model: har tushgan bonus — alohida «lot» (`bonus_lots`): summasi, qoldig'i,
 * muddati. Balans = muddati o'tmagan lotlar qoldig'i. Rad etilgan variant:
 * bitta balans ustuni — «10 000 so'm 15-yanvarda yonadi» deb bo'lmasdi va
 * bekor qilingan buyurtma bonusi qaysi muddat bilan qaytishi noma'lum edi.
 */

export const BONUS_KINDS = [
  'kabinet',
  'birthday',
  'manual',
  'cashback',
  'referral',
] as const;
export type BonusKind = (typeof BONUS_KINDS)[number];

export interface BonusLotView {
  id: string;
  remaining: number;
  expiresAt: Date;
}

/** Tushgan kundan `months` oy keyin, shu soatda. */
export function bonusExpiresAt(from: Date, months: number): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  // 31-yanvar + 1 oy → 28/29-fevral (mart emas).
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

const live = (lots: BonusLotView[], now: Date) =>
  lots
    .filter((l) => l.remaining > 0.009 && l.expiresAt.getTime() > now.getTime())
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());

/** Toshkent sanasi (UTC+5) — «qaysi kuni yonadi» shu kun bo'yicha. */
const tashkentDay = (d: Date) =>
  new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

export interface BonusBalance {
  available: number;
  /** Eng yaqin yonadigan qism: shu KUNI yonadigan lotlar yig'indisi. */
  nextExpiry: { amount: number; at: string } | null;
}

export function bonusBalance(lots: BonusLotView[], now: Date): BonusBalance {
  const alive = live(lots, now);
  const available = round(alive.reduce((s, l) => s + l.remaining, 0));
  if (!alive.length) return { available, nextExpiry: null };
  const first = alive[0];
  const day = tashkentDay(first.expiresAt);
  const amount = alive
    .filter((l) => tashkentDay(l.expiresAt) === day)
    .reduce((s, l) => s + l.remaining, 0);
  return {
    available,
    nextExpiry: { amount: round(amount), at: first.expiresAt.toISOString() },
  };
}

/**
 * `want` so'mni lotlardan oladi — AVVAL TEZ YONADIGANIDAN (mijoz foydasiga:
 * yonib ketadigani birinchi sarflanadi). Muddati o'tgan lot olinmaydi.
 */
export function takeFromLots(
  lots: BonusLotView[],
  want: number,
  now: Date,
): { lotId: string; amount: number }[] {
  let left = round(Math.max(0, want));
  const out: { lotId: string; amount: number }[] = [];
  for (const l of live(lots, now)) {
    if (left <= 0.009) break;
    const take = round(Math.min(l.remaining, left));
    out.push({ lotId: l.id, amount: take });
    left = round(left - take);
  }
  return out;
}

/**
 * Buyurtmaga qancha bonus ishlatiladi. Uch chegara:
 * - mijozda bori (`available`);
 * - aksiyadan keyingi summaning `maxPayPercent` foizi;
 * - hali TO'LANMAGAN qism: avans olingan buyurtmada bonus to'langan
 *   pulni «ortiqcha» qilib qo'ymasin (qaytim chiqib qolardi).
 * Butun so'mgacha pastga yaxlitlanadi — tiyin bonus bo'lmaydi.
 */
export function redeemableBonus(input: {
  available: number;
  total: number;
  paid: number;
  maxPayPercent: number;
}): number {
  const { available, total, paid, maxPayPercent } = input;
  if (total <= 0 || available <= 0) return 0;
  const cap = (total * Math.min(100, Math.max(0, maxPayPercent))) / 100;
  const unpaid = Math.max(0, total - Math.max(0, paid));
  return Math.max(0, Math.floor(Math.min(available, cap, unpaid)));
}

const round = (n: number) => Math.round(n * 100) / 100;
