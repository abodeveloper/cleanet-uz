/** Dialog / jadval / karta — uch maosh turi. */
export type PayStructure = 'work_only' | 'base_only' | 'base_and_work';

export function resolvePayStructure(input: {
  wageType?: string | null;
  workRatesEnabled?: boolean | null;
} | null | undefined): PayStructure | null {
  if (!input) return null;
  if (input.wageType === 'none') return 'work_only';
  if (input.workRatesEnabled === false) return 'base_only';
  if (
    input.wageType === 'daily_fixed' ||
    input.wageType === 'daily' ||
    input.wageType === 'monthly'
  ) {
    return 'base_and_work';
  }
  return null;
}

export function payStructureLabelKey(
  structure: PayStructure | null | undefined,
): string {
  if (structure === 'work_only') return 'compensationPlan.payModeWorkOnly';
  if (structure === 'base_only') return 'compensationPlan.payModeBaseOnly';
  if (structure === 'base_and_work') {
    return 'compensationPlan.payModeBaseAndWork';
  }
  return 'users.detail.payUnsetSub';
}
