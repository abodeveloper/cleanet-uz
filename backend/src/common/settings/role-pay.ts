import { UserRole } from '../enums';

/**
 * Rol → ish haqi shakli. Yagona manba: dialog, resolve, bilim bazasi shu katalogga
 * tayanadi. «Hamma rolga hammasi» aralashmasin.
 *
 * - base: oylik / kunlik / (ixtiyoriy) faqat ish
 * - unitLabor: sex/joyida birlik yoki foiz (work_log)
 * - dualLabor: yuvish VA qadoqlash (menejer) — tarif ish tomoniga qarab
 * - driver / operator: buyurtma foizi
 * - baseOnly: faqat asosiy maosh (+ qo‘lda bonus/jarima)
 */

export type LaborSide = 'wash' | 'pack' | 'on_site';

export type RolePaySpec = {
  /** Asosiy maosh (oylik/kunlik) mumkin. */
  baseWage: true;
  /**
   * «Faqat ish» (WageType.none). Kassir/admin uchun false —
   * ularda ish bo‘yicha haq yo‘q, none = nol maosh.
   */
  allowWageNone: boolean;
  /** Sex/joyida birlik yoki foiz (work_log). */
  unitLabor: boolean;
  /**
   * Bitta xodim yuvish ham, qadoqlash ham qiladi.
   * Tarif work_log.role (WASHER/PACKAGER) bo‘yicha tanlanadi.
   */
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
  [UserRole.WASHER]: UNIT,
  [UserRole.PACKAGER]: UNIT,
  [UserRole.ON_SITE_WASHER]: UNIT,
  [UserRole.MANAGER]: {
    baseWage: true,
    allowWageNone: true,
    unitLabor: true,
    dualLabor: true,
    driver: false,
    operator: false,
  },
  [UserRole.DRIVER]: {
    baseWage: true,
    allowWageNone: true,
    unitLabor: false,
    dualLabor: false,
    driver: true,
    operator: false,
  },
  [UserRole.OPERATOR]: {
    baseWage: true,
    allowWageNone: true,
    unitLabor: false,
    dualLabor: false,
    driver: false,
    operator: true,
  },
  [UserRole.CASHIER]: BASE_ONLY,
  [UserRole.COMPANY_ADMIN]: BASE_ONLY,
};

const FALLBACK: RolePaySpec = BASE_ONLY;

export function rolePayFor(
  role: string | UserRole | null | undefined,
): RolePaySpec {
  if (!role) return FALLBACK;
  return ROLE_PAY[role] ?? FALLBACK;
}

export function hasWorkRates(role: string | UserRole | null | undefined): boolean {
  const s = rolePayFor(role);
  return s.unitLabor || s.driver || s.operator;
}

/** work_log roli → labor tomoni (override kaliti). */
export function laborSideFromWorkLogRole(
  workRole: string,
): LaborSide | null {
  if (workRole === 'packager') return 'pack';
  if (workRole === 'on_site_washer') return 'on_site';
  if (workRole === 'washer') return 'wash';
  return null;
}

/**
 * Eski override (side yo‘q) qaysi tomonga tegishli.
 * Yuvuvchi/menejer → wash; qadoqlovchi → pack; joyida → on_site.
 */
export function defaultOverrideSide(
  workerRole: string | UserRole,
): LaborSide {
  if (workerRole === UserRole.PACKAGER || workerRole === 'packager') {
    return 'pack';
  }
  if (
    workerRole === UserRole.ON_SITE_WASHER ||
    workerRole === 'on_site_washer'
  ) {
    return 'on_site';
  }
  return 'wash';
}

export type ServiceRateOverrideRow = {
  serviceId: string;
  rate: number;
  /** dualLabor / aniq tomon. Yo‘q = defaultOverrideSide(worker). */
  side?: LaborSide;
};

/** Override qatoridan ish tomoniga mos stavkani topish. */
export function findServiceRateOverride(
  overrides: ServiceRateOverrideRow[] | null | undefined,
  serviceId: string,
  side: LaborSide,
  workerRole: string | UserRole,
): number | null {
  if (!overrides?.length) return null;
  const def = defaultOverrideSide(workerRole);
  const exact = overrides.find(
    (o) => o.serviceId === serviceId && o.side === side,
  );
  if (exact) return Number(exact.rate) || 0;
  // Eski yozuv: side yo‘q — faqat default tomonga
  if (side === def) {
    const legacy = overrides.find(
      (o) => o.serviceId === serviceId && o.side == null,
    );
    if (legacy) return Number(legacy.rate) || 0;
  }
  return null;
}
