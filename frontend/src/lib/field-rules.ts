/**
 * «Jismoniy joy» maydonlari — backend katalogining oynasi
 * (`common/settings/field-rules.ts`). Rejimlar `/companies/branding` javobida
 * hisoblangan holda keladi.
 */
export const COMPANY_FIELDS = {
  INTAKE_LOCATION: 'intake_location',
  PACKAGING_RACK: 'packaging_rack',
  DRYING_LOCATION: 'drying_location',
  WAREHOUSE_LOCATION: 'warehouse_location',
} as const;

export type CompanyFieldCode =
  (typeof COMPANY_FIELDS)[keyof typeof COMPANY_FIELDS];

export const FIELD_MODES = ['off', 'optional', 'required'] as const;
export type FieldMode = (typeof FIELD_MODES)[number];

export type CompanyFieldRules = Partial<Record<CompanyFieldCode, FieldMode>>;

/** Sozlama yuklanmaguncha ishlatiladigan defaultlar (backend bilan bir xil). */
export const DEFAULT_FIELD_MODES: Record<CompanyFieldCode, FieldMode> = {
  intake_location: 'required',
  drying_location: 'required',
  packaging_rack: 'required',
  warehouse_location: 'required',
};

export function fieldMode(
  field: CompanyFieldCode,
  rules?: CompanyFieldRules,
): FieldMode {
  return rules?.[field] ?? DEFAULT_FIELD_MODES[field];
}

export function isFieldVisible(
  field: CompanyFieldCode,
  rules?: CompanyFieldRules,
): boolean {
  return fieldMode(field, rules) !== 'off';
}

export function isFieldRequired(
  field: CompanyFieldCode,
  rules?: CompanyFieldRules,
): boolean {
  return fieldMode(field, rules) === 'required';
}
