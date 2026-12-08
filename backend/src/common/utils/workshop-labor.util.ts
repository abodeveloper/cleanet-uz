import { UserRole } from '../enums';

/**
 * Sex ishi (yuvish/qadoqlash) — yuvuvchi va qadoqlovchi qiladi (rahbar
 * tuzatish uchun). Menejer sexda ISHLAMAYDI — faqat nazorat qiladi
 * (foydalanuvchi qarori, 2026-11-09): navbatni va jamoa doskasini ko'radi.
 */

export type WorkshopLaborSide = 'wash' | 'pack';

/** Yuvish amallarini bajarish (boshlash, yakunlash, bekor). */
export function canPerformWashLabor(
  role: string | UserRole | undefined,
): boolean {
  return role === UserRole.WASHER || role === UserRole.COMPANY_ADMIN;
}

/** Qadoqlash amallarini bajarish. */
export function canPerformPackLabor(
  role: string | UserRole | undefined,
): boolean {
  return role === UserRole.PACKAGER || role === UserRole.COMPANY_ADMIN;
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

/** Sex xodimi haqida qoidalar uchun yetarli maydonlar. */
export type WorkshopWorker = {
  role: string | UserRole;
  workshopExtraJobs?: WorkshopLaborSide[] | null;
  washLineIds?: string[] | null;
  /** Biriktirilgan qo'shimcha ishlar kaliti (`workKey`). */
  workshopWorks?: string[] | null;
};

export function roleForSide(side: WorkshopLaborSide): UserRole {
  return side === 'wash' ? UserRole.WASHER : UserRole.PACKAGER;
}

/** Xodim bajaradigan ishlar: lavozimi va qo'shimcha ishi. Birinchisi — asosiysi. */
export function workshopSidesOf(
  worker: WorkshopWorker | null | undefined,
): WorkshopLaborSide[] {
  const main =
    worker?.role === UserRole.WASHER
      ? 'wash'
      : worker?.role === UserRole.PACKAGER
        ? 'pack'
        : null;
  if (!main) return [];
  const other = main === 'wash' ? 'pack' : 'wash';
  return worker?.workshopExtraJobs?.includes(other) ? [main, other] : [main];
}

/**
 * Xodim shu ishda qaysi bo'limlarni ko'radi; `null` — hammasini.
 * Bo'limga shu ish uchun HECH KIM biriktirilmagan bo'lsa uni hamma ko'radi:
 * aks holda buyum navbatda hech kimga ko'rinmay qolib ketardi.
 */
export function visibleWashLines(
  worker: WorkshopWorker,
  side: WorkshopLaborSide,
  staff: WorkshopWorker[],
  lineIds: string[],
): string[] | null {
  return visibleLinesAmong(
    worker,
    staff.filter((w) => workshopSidesOf(w).includes(side)),
    lineIds,
  );
}

/** `doers` — shu ishni qiladigan hamma xodim. */
export function visibleLinesAmong(
  worker: WorkshopWorker,
  doers: WorkshopWorker[],
  lineIds: string[],
): string[] | null {
  const own = (worker.washLineIds ?? []).filter((id) => lineIds.includes(id));
  if (!lineIds.length || !own.length) return null;
  const covered = new Set(
    doers.flatMap((w) => {
      const ids = (w.washLineIds ?? []).filter((id) => lineIds.includes(id));
      return ids.length ? ids : lineIds;
    }),
  );
  return lineIds.filter((id) => own.includes(id) || !covered.has(id));
}
