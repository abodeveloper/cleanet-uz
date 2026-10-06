import { StaffPenaltyType } from '../../common/enums';
import { PayrollAdjustmentType } from '../../entities/payroll-adjustment.entity';
import { penaltyTypeDef } from '../../common/settings/penalty-types';

/**
 * Mukofot/jarimani qanday olib tashlash mumkin — YAGONA qoida.
 *
 * - `delete` — qo'lda yozilgan va oyi hali MUHRLANMAGAN: «xato yozdim».
 *   Yozuv izsiz ketadi (moliyaviy audit jurnali qoladi).
 * - `cancel` — muhrlangan oyda yoki TIZIM yozgan (qayta yuvish, kechish
 *   radi, to'lov farqi, yo'qotish ishi): o'chirilmaydi, BEKOR qilinadi.
 *   Asl yozuv o'z kunida qoladi, qoldiqqa bekor qilingan kunda qaytadi.
 * - `none` — allaqachon bekor qilingan.
 *
 * Nega: ilgari yagona cheklov «kassa kuni yopilmagan» edi. Kassani har
 * kuni yopmaydigan korxonada jarima abadiy o'chirilar, muhrlangan oy
 * ko'chirmasi va imzolangan varaqa jimgina o'zgarar, tizim yozgan jarima
 * esa manbasidan (yo'qotish ishi, qayta yuvish) uzilib qolardi. Yopilgan
 * davrni o'zgartirmay teskari yozuv bilan tuzatish — 1C «сторно», Gusto
 * «void» va Uber «o'tgan hafta tuzatishlari» bilan bir xil model.
 */
export type AdjustmentRemoval = 'delete' | 'cancel' | 'none';

export function isSystemAdjustment(a: {
  type: PayrollAdjustmentType | string;
  penaltyType?: StaffPenaltyType | string | null;
  lossCaseId?: string | null;
  cashCloseId?: string | null;
  paymentId?: string | null;
  incentiveAwardId?: string | null;
}): boolean {
  // Manbaga bog'langan yozuv (yo'qotish ishi, kun yopishdagi kamomad)
  // o'chirilmaydi — bekor qilinadi, aks holda manbadan izsiz uzilardi.
  if (a.lossCaseId || a.cashCloseId || a.paymentId || a.incentiveAwardId) return true;
  if (a.type !== PayrollAdjustmentType.PENALTY || !a.penaltyType) return false;
  return penaltyTypeDef(a.penaltyType as StaffPenaltyType)?.source === 'system';
}

export function adjustmentRemoval(input: {
  system: boolean;
  cancelled: boolean;
  /** Yozilgan biznes kuni (`YYYY-MM-DD`). */
  recordedKey: string;
  /** Muhrlanmagan oyna boshi; `null` — bugungacha hammasi muhrlangan. */
  openFromKey: string | null;
}): AdjustmentRemoval {
  if (input.cancelled) return 'none';
  if (input.system) return 'cancel';
  if (input.openFromKey && input.recordedKey >= input.openFromKey)
    return 'delete';
  return 'cancel';
}
