import type { OperatorCallFormData } from '@/modules/follow-ups';

/** Shu maydonlarda xato bo'lsa bo'lim ochiladi — yig'ilganida ko'rinmasdi. */
export const EXTRA_FIELDS = [
  'urgentReason',
  'servicePriceOverrides',
  'servicePriceEnabled',
  'discountPercent',
  'discountAmount',
  'discountEnabled',
  'notes',
] as const satisfies readonly (keyof OperatorCallFormData)[];
