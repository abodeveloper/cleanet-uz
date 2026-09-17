/**
 * Rol → ish haqi shakli (frontend oynasi).
 * Backend: `common/settings/role-pay.ts` — mantiq u yerda; bu yerda UI gate.
 */

export type LaborSide = 'wash' | 'pack' | 'on_site';

export type RolePaySpec = {
  baseWage: true;
  allowWageNone: boolean;
  unitLabor: boolean;
  dualLabor: boolean;
  driver: boolean;
  operator: boolean;
};

const BASE_ONLY: RolePaySpec = {
  baseWage: true,
  allowWageNone: false,
  unitLabor: false,
  dualLabor: false,
  driver: false,
  operator: false,
};

const UNIT: RolePaySpec = {
  baseWage: true,
  allowWageNone: true,
  unitLabor: true,
  dualLabor: false,
  driver: false,
  operator: false,
};

const ROLE_PAY: Record<string, RolePaySpec> = {
  washer: UNIT,
  packager: UNIT,
  on_site_washer: UNIT,
  manager: {
    baseWage: true,
    allowWageNone: true,
    unitLabor: true,
    dualLabor: true,
    driver: false,
    operator: false,
  },
  driver: {
    baseWage: true,
    allowWageNone: true,
    unitLabor: false,
    dualLabor: false,
    driver: true,
    operator: false,
  },
  operator: {
    baseWage: true,
    allowWageNone: true,
    unitLabor: false,
    dualLabor: false,
    driver: false,
    operator: true,
  },
  cashier: BASE_ONLY,
  company_admin: BASE_ONLY,
};

export function rolePayFor(role: string | null | undefined): RolePaySpec {
  if (!role) return BASE_ONLY;
  return ROLE_PAY[role] ?? BASE_ONLY;
}

export function hasWorkRates(role: string | null | undefined): boolean {
  const s = rolePayFor(role);
  return s.unitLabor || s.driver || s.operator;
}
