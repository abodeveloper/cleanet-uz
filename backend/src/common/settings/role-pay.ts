import { UserRole } from '../enums';

/**
 * Rol → ish haqi shakli. Yagona manba: dialog, resolve, bilim bazasi shu katalogga
 * tayanadi. «Hamma rolga hammasi» aralashmasin.
 *
 * - wageTypes: rolga RUXSAT etilgan maosh turlari (quyida — nega)
 * - unitLabor: sex/joyida birlik yoki foiz (work_log)
 * - dualLabor: yuvish VA qadoqlash (menejer) — tarif ish tomoniga qarab
 * - driver / operator: buyurtma foizi
 * - baseOnly: faqat asosiy maosh (+ qo‘lda bonus/jarima)
 */

export type LaborSide = 'wash' | 'pack' | 'on_site';

/**
 * `WageType` qiymatlari (entity'ni bu yerga import qilmaslik uchun satr).
 * `monthly` — eski oklad, faqat TARIX uchun (tanlanmaydi).
 */
export type WageKind = 'daily_fixed' | 'daily' | 'none' | 'monthly';

/**
 * Oylikni kunlikka (va aksincha) aylantirishdagi ish kunlari soni —
 * `1792210000000-WageTypeByRole` migratsiyasida ishlatilgan (tarix).
 */
export const WORK_DAYS_PER_MONTH = 26;

/**
 * Oklad → «har kuni yoziladi» stavkasi: KALENDAR kunlari (30). Stavka
 * har kalendar kuni yoziladi, ya'ni 26 ish kuniga bo'linsa odam oyiga
 * ortiq olardi. Ekranda «≈ oyiga X (30 kun)» shu son bilan.
 */
export const CALENDAR_DAYS_PER_MONTH = 30;

export type RolePaySpec = {
  /**
   * Ruxsat etilgan maosh turlari, birinchisi — odatiy.
   *
   * HAMMADA kunlik stavka, rahbar QACHON yozilishini tanlaydi: har kuni
   * (`daily_fixed`) yoki faqat ish qilingan kuni (`daily`). Oklad (oylik)
   * yo'q — to'lov jadvali hammaga bitta va oklad u bilan to'qnashardi.
   * Odatiy: sex va maydonda — ish qilingan kuni; ofisda — har kuni
   * (buyurtma tushishi operatorga bog'liq emas, kassir/menejer ishini
   * tizim to'liq ko'rmaydi). Ofisda «ish qilingan kun» — tizimda amal
   * bajargan kun (`collectDailyActivityDays`), ixtiyoriy: loqayd
   * menejerga qo'yish uchun.
   */
  wageTypes: readonly WageKind[];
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

const FIELD_WAGES: readonly WageKind[] = ['daily', 'daily_fixed', 'none'];
const OFFICE_WAGES: readonly WageKind[] = ['daily_fixed', 'daily', 'none'];

const BASE_ONLY: RolePaySpec = {
  // Ish tarifi yo'q — «faqat ish» ma'nosiz (0 so'm bo'lardi).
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
  [UserRole.WASHER]: UNIT,
  [UserRole.PACKAGER]: UNIT,
  [UserRole.ON_SITE_WASHER]: UNIT,
  // Menejer sexda ishlamaydi (faqat nazorat) — ish tarifi yo'q, faqat
  // asosiy maosh; «faqat ish» (0 so'm) ma'nosiz.
  [UserRole.MANAGER]: BASE_ONLY,
  [UserRole.DRIVER]: {
    wageTypes: FIELD_WAGES,
    unitLabor: false,
    dualLabor: false,
    driver: true,
    operator: false,
  },
  [UserRole.OPERATOR]: {
    wageTypes: OFFICE_WAGES,
    unitLabor: false,
    dualLabor: false,
    driver: false,
    operator: true,
  },
  [UserRole.CASHIER]: BASE_ONLY,
  [UserRole.COMPANY_ADMIN]: BASE_ONLY,
};

const FALLBACK: RolePaySpec = BASE_ONLY;

/**
 * Ish haqi OLADIGAN lavozimmi. Korxona rahbari — biznes egasi: u o'ziga
 * maosh yozmaydi, pulni «Rahbar hisobi» dagi «Pul olish» bilan oladi
 * (`owner_movements` — xarajat emas, foydani kamaytirmaydi). Unga kunlik
 * stavka yozilsa foyda-zarar va «xodimlarga to'lanishi kerak» yolg'on
 * bo'lardi (foydalanuvchi: «u o'z biznesi uchun oylik olmaydi»).
 */
export function isPayrollStaff(role: string | UserRole | null | undefined): boolean {
  return (
    !!role && role !== UserRole.COMPANY_ADMIN && role !== UserRole.SUPER_ADMIN
  );
}

export function rolePayFor(
  role: string | UserRole | null | undefined,
): RolePaySpec {
  if (!role) return FALLBACK;
  return ROLE_PAY[role] ?? FALLBACK;
}

export function isWageTypeAllowed(
  role: string | UserRole | null | undefined,
  wageType: string,
): boolean {
  return (rolePayFor(role).wageTypes as readonly string[]).includes(wageType);
}

/** Rolning odatiy maosh turi (yangi reja, rol almashganda). */
export function defaultWageType(
  role: string | UserRole | null | undefined,
): WageKind {
  return rolePayFor(role).wageTypes[0];
}

/**
 * SOZLANMAGAN reja (xodim yaratilganda tizim yozadigan qator) turi: ish
 * tarifi bor rolda «faqat ish bo'yicha», qolganida rolning odatiy turi.
 * Odatiy kunlik tur bu yerda 0 stavka bilan yozilardi va oyna rahbarga
 * hech kim tanlamagan «Asosiy maosh va ish» ni ko'rsatardi — «Saqlash»
 * esa 0 stavka tufayli o'chiq turardi.
 */
export function initialWageType(
  role: string | UserRole | null | undefined,
): WageKind {
  return isWageTypeAllowed(role, 'none') ? 'none' : defaultWageType(role);
}

/**
 * Rol almashganda ruxsat etilmagan turdan yangisiga o'tish, aks holda
 * xodim yangi rolda 0 so'mga tushib qolardi:
 * - eski oklad → «har kuni» (oklad ÷ 30 kalendar kun, so'mgacha);
 * - «faqat ish» (ish tarifi yo'q rolga) → rolning odatiy turi, 0 stavka.
 * Kunlik ikki rejim hamma rolda ruxsat — ular o'zgarmaydi.
 */
export function convertBaseWage(
  from: { wageType: string; baseMonthly: number; dailyRate: number },
  role: string | UserRole | null | undefined,
): { wageType: WageKind; baseMonthly: number; dailyRate: number } | null {
  if (isWageTypeAllowed(role, from.wageType)) return null;
  const allowed = rolePayFor(role).wageTypes;
  if (from.wageType === 'monthly' && allowed.includes('daily_fixed')) {
    return {
      wageType: 'daily_fixed',
      baseMonthly: 0,
      dailyRate: monthlyToDailyRate(from.baseMonthly),
    };
  }
  return { wageType: allowed[0], baseMonthly: 0, dailyRate: 0 };
}

/** Oklad → kunlik stavka (30 kalendar kun, so'mgacha yaxlit). */
export function monthlyToDailyRate(baseMonthly: number): number {
  return Math.round((Number(baseMonthly) || 0) / CALENDAR_DAYS_PER_MONTH);
}

export function hasWorkRates(
  role: string | UserRole | null | undefined,
): boolean {
  const s = rolePayFor(role);
  return s.unitLabor || s.driver || s.operator;
}

/** work_log roli → labor tomoni (override kaliti). */
export function laborSideFromWorkLogRole(workRole: string): LaborSide | null {
  if (workRole === 'packager') return 'pack';
  if (workRole === 'on_site_washer') return 'on_site';
  if (workRole === 'washer') return 'wash';
  return null;
}

/**
 * Eski override (side yo‘q) qaysi tomonga tegishli.
 * Yuvuvchi/menejer → wash; qadoqlovchi → pack; joyida → on_site.
 */
export function defaultOverrideSide(workerRole: string | UserRole): LaborSide {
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
