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
  | 'disabled'
  | 'not_allowed'
  | 'cancelled'
  | 'too_small'
  | 'too_large'
  | null;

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
export function settleDelta(reserved: number, actualWithMarkup: number): number {
  return Math.round(Math.max(0, reserved) - Math.max(0, actualWithMarkup));
}

export function money(value: string | number | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
