/**
 * Kechirim turlarining sof ro'yxati — UI'ga bog'liq emas.
 *
 * `lib/waiver-types.ts` bu yerdan oladi va ustiga ikonka/badge uslubini
 * qo'shadi. Mobil ilova esa aynan shu faylni import qiladi: u yerda web
 * `Badge` komponenti yo'q, shuning uchun to'liq faylni ulashib bo'lmaydi.
 */
export type WaiverTypeId =
  | 'threshold'
  | 'uncollectible'
  | 'goodwill'
  | 'quality'
  | 'error'
  | 'other';

/** Hisobot filtr / badge — barcha turlar. */
export const WAIVER_TYPE_IDS: WaiverTypeId[] = [
  'threshold',
  'uncollectible',
  'goodwill',
  'quality',
  'error',
  'other',
];

/** Qo'lda tanlanadigan tur — `threshold` ni tizim o'zi qo'yadi. */
export type ManualWaiverTypeId = Exclude<WaiverTypeId, 'threshold'>;

/** Qarz yopishda qo'lda tanlanadigan turlar (threshold tizimniki). */
export const WAIVER_TYPE_MANUAL_IDS: ManualWaiverTypeId[] = [
  'uncollectible',
  'goodwill',
  'quality',
  'error',
  'other',
];

export function isWaiverTypeId(
  value: string | null | undefined,
): value is WaiverTypeId {
  return !!value && (WAIVER_TYPE_IDS as string[]).includes(value);
}
