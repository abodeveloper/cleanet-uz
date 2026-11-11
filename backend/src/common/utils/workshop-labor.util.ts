import { UserRole } from '../enums';

/**
 * Sex ishi (yuvish/qadoqlash) — yuvuvchi va qadoqlovchi qiladi (rahbar
 * tuzatish uchun). Menejer sexda ISHLAMAYDI — faqat nazorat qiladi
 * (foydalanuvchi qarori, 2026-11-09): navbatni va jamoa doskasini ko'radi.
 */

export type WorkshopLaborSide = 'wash' | 'pack';

/** Yuvish amallarini bajarish (boshlash, yakunlash, bekor). */
export function canPerformWashLabor(role: string | UserRole | undefined): boolean {
  return (
    role === UserRole.WASHER ||
    role === UserRole.COMPANY_ADMIN
  );
}

/** Qadoqlash amallarini bajarish. */
export function canPerformPackLabor(role: string | UserRole | undefined): boolean {
  return (
    role === UserRole.PACKAGER ||
    role === UserRole.COMPANY_ADMIN
  );
}

/** Jamoaga a’zo bo‘lishi mumkin (yordamchi / lead). Admin emas — u odatda o‘zi ishlamaydi. */
export function isWashTeamEligibleRole(role: UserRole): boolean {
  return role === UserRole.WASHER;
}

export function isPackTeamEligibleRole(role: UserRole): boolean {
  return role === UserRole.PACKAGER;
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
