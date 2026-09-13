import { UserRole } from '../enums';

/**
 * Sex ishi (yuvish/qadoqlash) — lavozim emas, bosqich.
 * Menejer ofis roli bo‘lib qoladi, lekin polga tushib ishlay oladi
 * va work_log orqali haq oladi (WorkLogRole.WASHER / PACKAGER).
 */

export type WorkshopLaborSide = 'wash' | 'pack';

/** Yuvish amallarini bajarish (boshlash, yakunlash, bekor). */
export function canPerformWashLabor(role: string | UserRole | undefined): boolean {
  return (
    role === UserRole.WASHER ||
    role === UserRole.MANAGER ||
    role === UserRole.COMPANY_ADMIN
  );
}

/** Qadoqlash amallarini bajarish. */
export function canPerformPackLabor(role: string | UserRole | undefined): boolean {
  return (
    role === UserRole.PACKAGER ||
    role === UserRole.MANAGER ||
    role === UserRole.COMPANY_ADMIN
  );
}

/** Jamoaga a’zo bo‘lishi mumkin (yordamchi / lead). Admin emas — u odatda o‘zi ishlamaydi. */
export function isWashTeamEligibleRole(role: UserRole): boolean {
  return role === UserRole.WASHER || role === UserRole.MANAGER;
}

export function isPackTeamEligibleRole(role: UserRole): boolean {
  return role === UserRole.PACKAGER || role === UserRole.MANAGER;
}

/** Navbat/summary: rol yoki department dan yuvish/qadoqlash tomoni. */
export function resolveWorkshopLaborSide(
  role: string | UserRole,
  department?: WorkshopLaborSide | null,
  stage?: string | null,
): WorkshopLaborSide | null {
  if (role === UserRole.WASHER) return 'wash';
  if (role === UserRole.PACKAGER) return 'pack';
  if (role === UserRole.MANAGER || role === UserRole.COMPANY_ADMIN) {
    if (department === 'wash' || department === 'pack') return department;
    if (stage === 'queued' || stage === 'washing') return 'wash';
    if (stage === 'queue' || stage === 'packaging') return 'pack';
    return null;
  }
  return null;
}
