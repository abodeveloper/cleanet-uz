import {
  COMPANY_ASSIGNABLE_ROLES,
  StaffPenaltyType,
  UserRole,
} from '../enums';

export type PenaltySource = 'system' | 'manual';

export interface PenaltyTypeDef {
  id: StaffPenaltyType;
  source: PenaltySource;
  applicableRoles: UserRole[];
}

/** Barcha xodim jarimasi turlari — tizim va qo'lda. */
export const STAFF_PENALTY_CATALOG: PenaltyTypeDef[] = [
  {
    id: StaffPenaltyType.WAIVER_REJECTED,
    source: 'system',
    applicableRoles: [UserRole.DRIVER, UserRole.ON_SITE_WASHER],
  },
  {
    id: StaffPenaltyType.REWASH,
    source: 'system',
    applicableRoles: [
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    id: StaffPenaltyType.CASH_SHORTAGE,
    source: 'manual',
    applicableRoles: [UserRole.DRIVER, UserRole.CASHIER],
  },
  {
    id: StaffPenaltyType.PAYMENT_DISCREPANCY,
    source: 'system',
    applicableRoles: [UserRole.DRIVER, UserRole.ON_SITE_WASHER],
  },
  {
    id: StaffPenaltyType.LATE_LOGISTICS,
    source: 'manual',
    applicableRoles: [UserRole.DRIVER],
  },
  {
    id: StaffPenaltyType.LOST_ITEM,
    source: 'manual',
    applicableRoles: [
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    id: StaffPenaltyType.QUALITY,
    source: 'manual',
    applicableRoles: [
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
      UserRole.CASHIER,
    ],
  },
  {
    id: StaffPenaltyType.DISCIPLINE,
    source: 'manual',
    applicableRoles: [...COMPANY_ASSIGNABLE_ROLES],
  },
  {
    id: StaffPenaltyType.OTHER,
    source: 'manual',
    applicableRoles: [...COMPANY_ASSIGNABLE_ROLES],
  },
  {
    id: StaffPenaltyType.REWASH_PAY_BACK,
    source: 'system',
    applicableRoles: [
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
      UserRole.MANAGER,
    ],
  },
  {
    id: StaffPenaltyType.INCENTIVE_REVOKED,
    source: 'system',
    applicableRoles: [UserRole.WASHER, UserRole.MANAGER],
  },
];

const BY_ID = new Map(STAFF_PENALTY_CATALOG.map((d) => [d.id, d]));

export function isStaffPenaltyType(
  value: string | null | undefined,
): value is StaffPenaltyType {
  return !!value && BY_ID.has(value as StaffPenaltyType);
}

export function penaltyTypeDef(
  id: StaffPenaltyType,
): PenaltyTypeDef | undefined {
  return BY_ID.get(id);
}

/** Qo'lda kiritish uchun — rol bo'yicha tanlash mumkin bo'lgan turlar. */
export function manualPenaltyTypesForRole(role: UserRole): StaffPenaltyType[] {
  return STAFF_PENALTY_CATALOG.filter(
    (d) => d.source === 'manual' && d.applicableRoles.includes(role),
  ).map((d) => d.id);
}

export function assertManualPenaltyForRole(
  role: UserRole,
  penaltyType: StaffPenaltyType,
): void {
  const def = BY_ID.get(penaltyType);
  if (!def || def.source !== 'manual') {
    throw new Error('INVALID_PENALTY_TYPE');
  }
  if (!def.applicableRoles.includes(role)) {
    throw new Error('PENALTY_TYPE_ROLE_MISMATCH');
  }
}

/** Qo'lda jarima turi qaysi rollarga yoziladi (select filtri uchun). */
export function rolesForManualPenalty(
  penaltyType: StaffPenaltyType,
): UserRole[] {
  const def = BY_ID.get(penaltyType);
  if (!def || def.source !== 'manual') return [];
  return [...def.applicableRoles];
}
