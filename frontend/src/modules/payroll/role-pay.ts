/**
 * Rol → ish haqi shakli (frontend oynasi).
 * Backend: `common/settings/role-pay.ts` — mantiq u yerda; bu yerda UI gate.
 */

export type LaborSide = 'wash' | 'pack' | 'on_site';

/**
 * `WageType` qiymatlari. `monthly` — eski oklad, faqat TARIX (tanlanmaydi).
 */
export type WageKind = 'daily_fixed' | 'daily' | 'none' | 'monthly';

/** «Har kuni» stavka ostidagi «≈ oyiga» — 30 kalendar kun (backend bilan bir). */
export const CALENDAR_DAYS_PER_MONTH = 30;

export type RolePaySpec = {
  /**
   * Ruxsat etilgan maosh turlari, birinchisi — odatiy. HAMMADA kunlik
   * stavka: har kuni (`daily_fixed`) yoki faqat ish qilingan kuni
   * (`daily`); sex/maydonda odatiy — ish kuni, ofisda — har kuni. Oklad
   * yo'q. Qaror serverda (`common/settings/role-pay.ts`).
   */
  wageTypes: readonly WageKind[];
  unitLabor: boolean;
  dualLabor: boolean;
  driver: boolean;
  operator: boolean;
};

const FIELD_WAGES: readonly WageKind[] = ['daily', 'daily_fixed', 'none'];
const OFFICE_WAGES: readonly WageKind[] = ['daily_fixed', 'daily', 'none'];

const BASE_ONLY: RolePaySpec = {
  wageTypes: ['daily_fixed', 'daily'],
  unitLabor: false,
  dualLabor: false,
  driver: false,
  operator: false,
};

const UNIT: RolePaySpec = {
  wageTypes: FIELD_WAGES,
  unitLabor: true,
  dualLabor: false,
  driver: false,
  operator: false,
};

const ROLE_PAY: Record<string, RolePaySpec> = {
  washer: UNIT,
  packager: UNIT,
  on_site_washer: UNIT,
  // Menejer sexda ishlamaydi (faqat nazorat) — ish tarifi yo'q, faqat
  // asosiy maosh; «faqat ish» (0 so'm) ma'nosiz.
  manager: BASE_ONLY,
  driver: {
    wageTypes: FIELD_WAGES,
    unitLabor: false,
    dualLabor: false,
    driver: true,
    operator: false,
  },
  operator: {
    wageTypes: OFFICE_WAGES,
    unitLabor: false,
    dualLabor: false,
    driver: false,
    operator: true,
  },
  cashier: BASE_ONLY,
  company_admin: BASE_ONLY,
};

/**
 * Ish haqi OLADIGAN lavozimmi (backend `role-pay.ts` → `isPayrollStaff`).
 * Korxona rahbari — biznes egasi: maosh yozilmaydi, pulni «Rahbar hisobi»
 * dagi «Pul olish» bilan oladi.
 */
export function isPayrollStaff(role: string | null | undefined): boolean {
  return !!role && role !== 'company_admin' && role !== 'super_admin';
}

/** Lavozimda ish bo'yicha haq bormi (birlik tarifi, haydovchi, operator). */
export function hasWorkPay(role: string | null | undefined): boolean {
  const spec = rolePayFor(role);
  return spec.unitLabor || spec.driver || spec.operator;
}

export function rolePayFor(role: string | null | undefined): RolePaySpec {
  if (!role) return BASE_ONLY;
  return ROLE_PAY[role] ?? BASE_ONLY;
}

export function isWageTypeAllowed(
  role: string | null | undefined,
  wageType: string,
): boolean {
  return (rolePayFor(role).wageTypes as readonly string[]).includes(wageType);
}

export function hasWorkRates(role: string | null | undefined): boolean {
  const s = rolePayFor(role);
  return s.unitLabor || s.driver || s.operator;
}
