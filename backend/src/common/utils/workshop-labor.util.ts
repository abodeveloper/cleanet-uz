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
    if (stage === 'queue' || stage === 'packaging' || stage === 'drying')
      return 'pack';
    return null;
  }
  return null;
}

/** Ish → bo'limlar. `'all'` — hammasi (keyin ochilgani ham); yo'q ish — ruxsat yo'q. */
export type WorkshopJobs = Partial<Record<WorkshopLaborSide, 'all' | string[]>>;

/** Sex xodimi haqida qoidalar uchun yetarli maydonlar. */
export type WorkshopWorker = {
  role: string | UserRole;
  workshopJobs?: WorkshopJobs | null;
  /** Ruxsat berilgan qo'shimcha ishlar (`workGrant`). */
  workshopWorks?: string[] | null;
};

export const isWorkshopRole = (role: string | UserRole | undefined): boolean =>
  role === UserRole.WASHER || role === UserRole.PACKAGER;

export function roleForSide(side: WorkshopLaborSide): UserRole {
  return side === 'wash' ? UserRole.WASHER : UserRole.PACKAGER;
}

const mainSide = (role: string | UserRole): WorkshopLaborSide =>
  role === UserRole.WASHER ? 'wash' : 'pack';

/** Ruxsatlari; rahbar belgilamagan bo'lsa — lavozimining ishi hamma bo'limda. */
export function workshopJobsOf(
  worker: WorkshopWorker | null | undefined,
): WorkshopJobs {
  if (!worker || !isWorkshopRole(worker.role)) return {};
  return worker.workshopJobs ?? { [mainSide(worker.role)]: 'all' };
}

/**
 * Yuvish/qadoqlashdan qaysilarini qiladi, lavozimining ishi birinchi. Bo'sh
 * bo'lishi mumkin: faqat dazmollaydigan odam (egasi, 2026-12-15).
 */
export function workshopSidesOf(
  worker: WorkshopWorker | null | undefined,
): WorkshopLaborSide[] {
  const jobs = workshopJobsOf(worker);
  const main = mainSide(worker?.role ?? '');
  const other = main === 'wash' ? 'pack' : 'wash';
  return [main, other].filter((side): side is WorkshopLaborSide =>
    Boolean(jobs[side as 'wash']?.length),
  );
}

/**
 * Ruxsat, ichki qoida va rag'bat uchun xodim qaysi «ish rollari»da turadi
 * (egasi 2026-12-21: «Tsex xodimi» — sozlama ishga qaraydi, lavozimga emas).
 * Saqlangan `washer` / `packager` grant'i endi «yuvadiganlar» /
 * «qadoqlaydiganlar» degani: ham yuvib, ham qadoqlaydigan odam ikkalasini
 * oladi, katta tsexda (bitta ish) hammasi avvalgidek.
 *
 * Yuvish ham, qadoqlash ham berilmagan tsex xodimi (faqat dazmol) — asosiy
 * ishi (saqlangan rol) bilan qoladi, aks holda «Hamma tsex xodimlari»
 * ruxsati unga yetmay qolardi. Tsexdan tashqari rol — o'zi.
 *
 * Rad etilgan: grant'ni har odamga alohida ko'chirish (migratsiya) —
 * sozlama ma'nosi bir xil qoladi, faqat o'qilishi o'zgaradi.
 */
export function workshopActingRoles(worker: WorkshopWorker): UserRole[] {
  if (!isWorkshopRole(worker.role)) return [worker.role as UserRole];
  const sides = workshopSidesOf(worker);
  return sides.length ? sides.map(roleForSide) : [worker.role as UserRole];
}

/** Tarif jadvalida ikkala ustun kerakmi: lavozimidan boshqa ishi ham bor. */
export function hasSecondJob(worker: WorkshopWorker): boolean {
  return workshopSidesOf(worker).some((side) => side !== mainSide(worker.role));
}

/**
 * Xodim shu ishda qaysi bo'limlarni ko'radi; `null` — hammasini, bo'sh — bu
 * ish unga ruxsat etilmagan. Bo'limda shu ishga HECH KIM ruxsatli bo'lmasa uni
 * shu ishni qiladigan hamma ko'radi: aks holda buyum navbatda hech kimga
 * ko'rinmay qolib ketardi.
 */
export function visibleWashLines(
  worker: WorkshopWorker,
  side: WorkshopLaborSide,
  staff: WorkshopWorker[],
  lineIds: string[],
): string[] | null {
  const linesOf = (w: WorkshopWorker): string[] => {
    const lines = workshopJobsOf(w)[side];
    if (lines === 'all') return lineIds;
    return (lines ?? []).filter((id) => lineIds.includes(id));
  };
  const jobs = workshopJobsOf(worker)[side];
  if (!jobs?.length) return [];
  if (jobs === 'all' || !lineIds.length) return null;
  const own = linesOf(worker);
  const covered = new Set(staff.flatMap(linesOf));
  return lineIds.filter((id) => own.includes(id) || !covered.has(id));
}
