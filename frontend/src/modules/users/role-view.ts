/**
 * «Xodimlar» sahifasining ROL bo'limlari — sof qoida (UI import qilmaydi).
 *
 * Sahifa REGISTR: kim, qanday rolda, qanday SOZLAMA bilan ishlaydi.
 * Hozirgi HOLAT (kim keldi, kim yo'lda, qo'lidagi pul) bu yerda YO'Q —
 * u o'z ish joyida: «Davomat», «Logistika», «Kassalar». Ikkinchi nusxa bir
 * kun boshqa raqam ko'rsatardi.
 *
 * Chiplar HAR DOIM ko'rinadi (xodim soniga qarab yashirilmaydi — sahifa
 * har korxonada bir xil bo'lsin); faqat korxonada yo'q rol chizilmaydi.
 */

import { POSITION_ORDER, countsByPosition } from './position';

/** Rollar tartibi (platforma sahifasi rolni o'zini ko'rsatadi). */
export const USER_ROLE_ORDER = [
  'operator',
  'manager',
  'cashier',
  'driver',
  'on_site_washer',
  'washer',
  'packager',
  'company_admin',
] as const;

export interface RoleTab {
  /** `''` — «Hammasi». */
  role: string;
  count: number;
}

/**
 * «Hammasi» doim birinchi; keyin soni bor rollar. Tanlangan rol soni 0
 * bo'lib qolsa ham turadi — undan chiqish yo'li yo'qolmasin.
 */
export function roleTabs(counts: Record<string, number> | undefined, selected: string): RoleTab[] {
  // Chip — LAVOZIM: yuvuvchi + qadoqlovchi bitta «Tsex xodimi» (`position.ts`).
  const c = countsByPosition(counts);
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const known = new Set<string>(POSITION_ORDER);
  const extra = Object.keys(c).filter((r) => !known.has(r));
  return [
    { role: '', count: total },
    ...[...POSITION_ORDER, ...extra]
      .filter((role) => (c[role] ?? 0) > 0 || role === selected)
      .map((role) => ({ role, count: c[role] ?? 0 })),
  ];
}

export type UserRoleColumn = 'vehicle' | 'cashDrawer' | 'payStructure' | 'schedule' | 'location' | 'telegram';

/**
 * Rol tanlanganda qo'shiladigan ustunlar. «Hammasi» da — hech biri: u
 * yerda faqat umumiy ustunlar (xodim, telefon, faollik, hisob), jadval
 * sig'sin. Davomat ustunlari faqat davomat yoqilganda, joy — faqat joy
 * tekshiruvi qo'llanadigan korxonada.
 */
export function roleColumns(
  role: string,
  opts: { attendance: boolean; location: boolean },
): UserRoleColumn[] {
  const schedule: UserRoleColumn[] = opts.attendance ? ['schedule'] : [];
  const location: UserRoleColumn[] = opts.attendance && opts.location ? ['location'] : [];
  switch (role) {
    case 'driver':
      return ['vehicle', 'payStructure', ...schedule, ...location];
    case 'on_site_washer':
      return ['payStructure', ...schedule, ...location];
    case 'workshop':
    case 'washer':
    case 'packager':
      return ['payStructure', ...schedule];
    case 'cashier':
      return ['cashDrawer', 'payStructure', ...schedule];
    case 'operator':
    case 'manager':
      return ['payStructure', ...schedule, 'telegram'];
    case 'company_admin':
      return ['telegram'];
    default:
      return [];
  }
}

export type RowProblem = 'payPlanMissing';

/**
 * Ism ostidagi ogohlantirish — faqat BOR bo'lsa. Ustunda allaqachon
 * ko'rinib turgan muammo takrorlanmaydi (rol bo'limida «To'lov shakli»
 * «Sozlanmagan» deb turadi). Yuzi yo'qligi «Hisob» ustunida — u yerda
 * bosilsa yuz kiritiladi.
 */
export function rowProblems(
  user: { payPlanMissing?: boolean },
  columns: readonly UserRoleColumn[],
): RowProblem[] {
  const out: RowProblem[] = [];
  if (user.payPlanMissing && !columns.includes('payStructure')) out.push('payPlanMissing');
  return out;
}
