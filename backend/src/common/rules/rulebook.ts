import { UserRole } from '../enums';
import type { CompanyActionCode } from '../permissions/action-permissions';

/**
 * Korxona ichki tartib-qoidalari — YAGONA manba.
 *
 * Bu SOZLAMA emas, MAZMUN. Shuning uchun `companies` qatoridagi JSONB emas,
 * alohida jadval (`company_rule_sections`): korxona qatori deyarli har
 * so'rovda o'qiladi va o'nlab bo'limli qo'llanma unga sig'maydi.
 *
 * Model — `action_permissions` bilan bir xil: shablon KODDA turadi, bazada
 * faqat KORXONA O'ZGARTIRGAN bo'limlar yotadi. Tegilmagan bo'lim shablonni
 * kuzatib boradi, ya'ni shablon yaxshilansa hamma korxonada yangilanadi.
 * «Shablonga qaytarish» = override qatorini o'chirish, boshqa hech narsa emas.
 */

/** Bo'lim kimga ko'rinadi. Bo'sh `roles` va `action` yo'q = HAMMAGA. */
export interface RuleSectionAudience {
  /**
   * Aniq rollar. Bo'sh bo'lsa — cheklov yo'q (agar `action` ham yo'q bo'lsa).
   */
  roles?: UserRole[];
  /**
   * Sozlanadigan amal. Bo'lim shu amal RUXSAT ETILGAN rollarga ko'rinadi.
   *
   * Nega kerak: «Sexga qabul» qoidasini kim o'qishi kerakligi korxonaga
   * bog'liq — birida qadoqlovchi, birida yuvuvchi qabul qiladi. Rolni
   * shablonga qotirib yozsak, qoida noto'g'ri odamga ko'rinardi.
   */
  action?: CompanyActionCode;
}

/** Shablondagi bo'lim (kodda turadi, bazaga yozilmaydi). */
export interface RuleTemplateSection extends RuleSectionAudience {
  key: string;
  title: string;
  body: string;
}

/** Bazadagi override qatori (faqat korxona tegib o'tgan bo'limlar). */
export interface StoredRuleSection {
  key: string;
  title: string | null;
  body: string | null;
  roles: string[] | null;
  sortOrder: number | null;
  isHidden: boolean;
  origin: RuleSectionOrigin;
  updatedAt?: Date | null;
}

export type RuleSectionOrigin = 'template' | 'custom';

/** O'qishga tayyor bo'lim: shablon + override birlashmasi. */
export interface ResolvedRuleSection {
  key: string;
  title: string;
  body: string;
  /** Kimga ko'rinadi (hisoblangan). Bo'sh = hammaga. */
  roles: UserRole[];
  sortOrder: number;
  origin: RuleSectionOrigin;
  /** Shablon bo'limi korxona tomonidan o'zgartirilganmi. */
  customized: boolean;
  /** Shablonda shu kalit bormi (o'chirilgan/qaytariladigan bo'limlar uchun). */
  fromTemplate: boolean;
}

/**
 * Shablon bo'limlari orasiga korxona o'z bo'limini qo'ya olishi uchun
 * tartib raqami zichlanmaydi: shablon 0, 10, 20 … bo'ladi.
 */
export const RULE_ORDER_STEP = 10;

export function templateSortOrder(index: number): number {
  return index * RULE_ORDER_STEP;
}

function normalizeRoles(roles: string[] | null | undefined): UserRole[] {
  if (!roles?.length) return [];
  const valid = Object.values(UserRole) as string[];
  // `super_admin` ataylab tashlanadi: u platforma roli, korxona qo'llanmasini
  // o'qimaydi va ro'yxatda turishi korxonaga uni tanlash mumkindek ko'rsatardi.
  const superAdmin: string = UserRole.SUPER_ADMIN;
  return roles.filter(
    (role): role is UserRole => valid.includes(role) && role !== superAdmin,
  );
}

/**
 * Shablon + korxona override'larini birlashtiradi.
 *
 * `actionRoles` — sozlanadigan amal bo'yicha ruxsat etilgan rollar
 * (`CompanyPermissionsService.rolesFor`). Berilmasa amal auditoriyasi
 * hisoblanmaydi va bo'lim hammaga ko'rinadi.
 */
export function resolveRulebook(
  template: RuleTemplateSection[],
  stored: StoredRuleSection[],
  actionRoles?: (action: CompanyActionCode) => UserRole[],
): ResolvedRuleSection[] {
  const byKey = new Map(stored.map((row) => [row.key, row]));
  const sections: ResolvedRuleSection[] = [];

  template.forEach((tpl, index) => {
    const row = byKey.get(tpl.key);
    byKey.delete(tpl.key);
    if (row?.isHidden) return;

    const audienceRoles = tpl.roles ?? [];
    const derived = tpl.action && actionRoles ? actionRoles(tpl.action) : [];
    // Override rollar berilgan bo'lsa ular shablon auditoriyasini ALMASHTIRADI:
    // korxona bo'limni boshqa xodimga yo'naltirgan bo'lishi mumkin.
    const roles = row?.roles
      ? normalizeRoles(row.roles)
      : dedupe([...audienceRoles, ...derived]);

    sections.push({
      key: tpl.key,
      title: row?.title?.trim() || tpl.title,
      body: row?.body?.trim() || tpl.body,
      roles,
      sortOrder: row?.sortOrder ?? templateSortOrder(index),
      origin: 'template',
      customized: Boolean(row && (row.title || row.body || row.roles)),
      fromTemplate: true,
    });
  });

  // Qolganlari — korxonaning o'z bo'limlari. Shablonda yo'q, lekin `template`
  // origin bilan yozilgan qator ham shu yerga tushadi: shablondan bo'lim
  // olib tashlansa uning matni yo'qolmasin.
  for (const row of byKey.values()) {
    if (row.isHidden) continue;
    sections.push({
      key: row.key,
      title: row.title?.trim() || '',
      body: row.body?.trim() || '',
      roles: normalizeRoles(row.roles),
      sortOrder: row.sortOrder ?? 0,
      origin: 'custom',
      customized: true,
      fromTemplate: false,
    });
  }

  return sections
    .filter((section) => section.title && section.body)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function dedupe(roles: UserRole[]): UserRole[] {
  return [...new Set(roles)];
}

/** Rolga tegishli bo'limlar. Bo'sh `roles` = hammaga. */
export function sectionsForRole(
  sections: ResolvedRuleSection[],
  role: UserRole | readonly UserRole[],
): ResolvedRuleSection[] {
  // Bir nechta rol — tsex xodimining ish rollari (`workshopActingRoles`):
  // ham yuvib, ham qadoqlaydigan odam ikkala bo'limni ko'radi.
  const roles: readonly UserRole[] = Array.isArray(role)
    ? role
    : [role as UserRole];
  return sections.filter(
    (section) =>
      section.roles.length === 0 ||
      section.roles.some((r) => roles.includes(r)),
  );
}
