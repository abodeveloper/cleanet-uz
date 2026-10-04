/**
 * Xodim jarimasi turlari — UI'ga bog'liq emas.
 *
 * `lib/penalty-types.ts` bu yerdan oladi va ustiga ikonka/badge uslubini
 * qo'shadi. Mobil ilova aynan shu faylni import qiladi.
 */
export type PenaltyTypeId =
  | 'waiver_rejected'
  | 'rewash'
  | 'cash_shortage'
  | 'payment_discrepancy'
  | 'late_logistics'
  | 'lost_item'
  | 'quality'
  | 'discipline'
  | 'other'
  | 'incentive_revoked'
  | 'rewash_pay_back';

export const PENALTY_TYPE_IDS: PenaltyTypeId[] = [
  'waiver_rejected',
  'rewash',
  'cash_shortage',
  'payment_discrepancy',
  'late_logistics',
  'lost_item',
  'quality',
  'discipline',
  'other',
  'incentive_revoked',
  'rewash_pay_back',
];

/** Qo'lda kiritiladigan jarima turlari. */
export const MANUAL_PENALTY_TYPE_IDS: Exclude<
  PenaltyTypeId,
  | 'waiver_rejected'
  | 'rewash'
  | 'payment_discrepancy'
  | 'incentive_revoked'
  | 'rewash_pay_back'
>[] = [
  'cash_shortage',
  'late_logistics',
  'lost_item',
  'quality',
  'discipline',
  'other',
];

/** Rol bo'yicha qo'lda tanlash mumkin bo'lgan turlar (backend katalogiga mos). */
const MANUAL_BY_ROLE: Record<string, PenaltyTypeId[]> = {
  driver: ['cash_shortage', 'late_logistics', 'lost_item', 'quality', 'discipline', 'other'],
  on_site_washer: ['lost_item', 'quality', 'discipline', 'other'],
  washer: ['lost_item', 'quality', 'discipline', 'other'],
  packager: ['lost_item', 'quality', 'discipline', 'other'],
  cashier: ['cash_shortage', 'quality', 'discipline', 'other'],
  operator: ['discipline', 'other'],
  company_admin: ['discipline', 'other'],
};

export function isPenaltyTypeId(
  value: string | null | undefined,
): value is PenaltyTypeId {
  return !!value && (PENALTY_TYPE_IDS as string[]).includes(value);
}

export function manualPenaltyTypesForRole(role: string): PenaltyTypeId[] {
  return MANUAL_BY_ROLE[role] ?? ['discipline', 'other'];
}

/** Shu jarima turi qaysi rollarga yoziladi (yo'qotish select filtri). */
export function rolesForManualPenalty(type: PenaltyTypeId): string[] {
  return Object.entries(MANUAL_BY_ROLE)
    .filter(([, types]) => types.includes(type))
    .map(([role]) => role);
}

export function roleAcceptsManualPenalty(
  role: string,
  type: PenaltyTypeId,
): boolean {
  return manualPenaltyTypesForRole(role).includes(type);
}

export function isManualPenaltyType(id: PenaltyTypeId): boolean {
  return (MANUAL_PENALTY_TYPE_IDS as string[]).includes(id);
}

export function isSystemPenaltyType(id: PenaltyTypeId): boolean {
  return (
    id === 'waiver_rejected' ||
    id === 'rewash' ||
    id === 'payment_discrepancy' ||
    id === 'incentive_revoked' ||
    id === 'rewash_pay_back'
  );
}

/**
 * Izohini TIZIM yozadigan jarima turlari («Qayta yuvish (#1 · 1–3) — …»).
 * Qolganlarida izohni odam yozadi — ekranda u «…» ichida, odamning o'z
 * so'zi sifatida ko'rsatiladi (`NoteText`). Backend: `penalty-types.ts`
 * dagi `source: 'system'`.
 */
export const SYSTEM_NOTE_PENALTY_TYPES: PenaltyTypeId[] = [
  'rewash',
  'waiver_rejected',
  'payment_discrepancy',
  'incentive_revoked',
  'rewash_pay_back',
];

export function isHumanWrittenPenaltyNote(type: string | null | undefined): boolean {
  return !SYSTEM_NOTE_PENALTY_TYPES.includes(type as PenaltyTypeId);
}
