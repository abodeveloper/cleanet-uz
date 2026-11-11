import type { LucideIcon } from 'lucide-react-native';
import { LayoutGrid, Sparkles } from 'lucide-react-native';
import type { UserRole } from '~/stores/auth-store';
import {
  canAccessMyPay,
  getNavItems,
  isNavGroup,
  type ActionPermissions,
  type AllowedActions,
  type NavBadgeKey,
  type NavEntry,
  type NavFlags,
  type NavItem,
} from './role-access';

/**
 * Mobil navigatsiya web MENYUSIDAN hosil bo'ladi (`getNavItems`).
 * Ya'ni yangi sahifa web sidebariga qo'shilsa, mobilda ham darhal
 * «Yana» ro'yxatida paydo bo'ladi — qo'lda sinxronlash shart emas.
 */

/** Tab fayli nomi = `app/(tabs)/<name>.tsx`. */
export type TabName =
  | 'index'
  | 'orders'
  | 'tasks'
  | 'plan'
  | 'operations'
  | 'finance'
  | 'cash-handover'
  | 'follow-ups'
  | 'companies'
  | 'my-cash'
  | 'my-work'
  | 'more';

export const ALL_TABS: TabName[] = [
  'index',
  'orders',
  'tasks',
  'plan',
  'operations',
  'finance',
  'cash-handover',
  'follow-ups',
  'companies',
  'my-cash',
  'my-work',
  'more',
];

export interface TabConfig {
  name: TabName;
  labelKey: string;
  icon: LucideIcon;
  /** Menyudagi mos yo'l — «Yana» ro'yxatidan chiqarib tashlash uchun. */
  path: string | null;
}

const MORE_TAB: TabConfig = {
  name: 'more',
  labelKey: 'mobile.tabs.more',
  icon: LayoutGrid,
  path: null,
};

/**
 * Rolning eng ko'p ishlatiladigan yo'llari — shular tabga chiqadi.
 * Ro'yxat tartibi = paneldagi tartib.
 */
const PRIMARY_PATHS: Record<UserRole, string[]> = {
  super_admin: ['/', '/companies'],
  company_admin: ['/', '/orders', '/workshop/wash', '/cash-handover'],
  manager: ['/', '/orders', '/follow-ups', '/workshop/wash'],
  operator: ['/', '/orders', '/follow-ups', '/workshop/wash'],
  cashier: ['/', '/orders', '/cash-handover', '/finance/income'],
  driver: ['/', '/tasks', '/tasks/plan', '/my-cash'],
  on_site_washer: ['/', '/tasks', '/my-cash'],
  washer: ['/', '/workshop/wash', '/my-work'],
  packager: ['/', '/workshop/pack', '/my-work'],
};

/**
 * Mobilda ekrani BOR bayroqli bandlar. Davomat va «Botdan so'rovlar» bu
 * yerda yo'q — ularning mobil ekrani hali qilinmagan, band ochilmaydigan
 * sahifaga olib borardi.
 */
const MOBILE_NAV_FLAGS: NavFlags = { vehicles: true };

/**
 * Pastki paneldagi QISQA yorliqlar.
 *
 * Menyu nomlari to'liq jumla bo'lishi mumkin («Bajarilgan ishlarim»), 78pt
 * enli tab esa uni «Bajarilgan i…» qilib qirqadi. Panel — mobilga xos
 * sirt, shuning uchun faqat u yerda qisqartma ishlatiladi; menyu, AI
 * lug'ati va sahifa sarlavhalari o'zgarishsiz qoladi.
 */
const TAB_LABEL_OVERRIDE: Record<string, string> = {
  '/': 'mobile.tabLabels.dashboard',
  '/tasks': 'mobile.tabLabels.tasks',
  '/workshop/wash': 'nav.workshopWash',
  '/workshop/pack': 'nav.workshopPack',
  '/my-work': 'mobile.tabLabels.myWork',
  '/my-cash': 'mobile.tabLabels.myCash',
  '/follow-ups': 'mobile.tabLabels.followUps',
};

/** Yo'l → tab fayli. Bu yerda yo'q yo'l tabga chiqmaydi. */
const PATH_TO_TAB: Record<string, TabName> = {
  '/': 'index',
  '/orders': 'orders',
  '/tasks': 'tasks',
  '/tasks/plan': 'plan',
  '/operations/workshop': 'operations',
  '/finance/income': 'finance',
  '/cash-handover': 'cash-handover',
  '/follow-ups': 'follow-ups',
  '/companies': 'companies',
  '/my-cash': 'my-cash',
  '/my-work': 'my-work',
};

function tabNameForPath(path: string, role: UserRole): TabName | undefined {
  // Bo‘lim sahifasi: maydonda «vazifalar» tabi, ofisda «ish jarayoni» tabi.
  if (path === '/workshop/wash' || path === '/workshop/pack') {
    return role === 'washer' || role === 'packager' ? 'tasks' : 'operations';
  }
  return PATH_TO_TAB[path];
}

function flattenNav(entries: NavEntry[]): NavItem[] {
  return entries.flatMap((entry) =>
    isNavGroup(entry) ? entry.children : [entry],
  );
}

/**
 * Pastki panel — ko'pi bilan 5 ta band, oxirgisi doim «Yana».
 * Chegara qat'iy: oltinchisidan boshlab yorliq qisqarib o'qilmay qoladi.
 */
export function getTabs(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  // Sozlanadigan amal ostidagi band (masalan «Yo'qotishlar») faqat shu
  // ro'yxat bilan ko'rinadi: rol o'zi yetarli emas, ruxsat korxona
  // sozlamasidan keladi.
  allowedActions?: AllowedActions,
): TabConfig[] {
  if (!role) return [MORE_TAB];

  const items = flattenNav(getNavItems(role, perms, allowedActions, MOBILE_NAV_FLAGS));
  const byPath = new Map(items.map((item) => [item.to, item]));

  const tabs: TabConfig[] = [];
  for (const path of PRIMARY_PATHS[role] ?? ['/']) {
    const name = tabNameForPath(path, role);
    const item = byPath.get(path);
    if (!name || !item) continue;
    tabs.push({
      name,
      // Haydovchida «Hozir» — menyudagi nomi, umumiy «Vazifalar» emas.
      labelKey: (role !== 'driver' && TAB_LABEL_OVERRIDE[path]) || item.labelKey,
      icon: item.icon,
      path,
    });
  }

  return [...tabs.slice(0, 4), MORE_TAB];
}

export function getTabConfig(
  name: TabName,
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): TabConfig | undefined {
  return getTabs(role, perms, allowedActions).find((tab) => tab.name === name);
}

export interface MoreItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  badgeKey?: NavBadgeKey;
}

export interface MoreSection {
  titleKey: string;
  items: MoreItem[];
}

/**
 * «Yana» ekrani — menyuning qolgan qismi.
 *
 * - Tabdagi bandlar takrorlanmaydi
 * - `/settings` Account bo'limida — menyuda takrorlanmaydi
 * - Tez-tez ishlatiladigan yo'llar yuqoriroq tartiblanadi
 */
export function getMoreSections(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): MoreSection[] {
  if (!role) return [];

  const inTabs = new Set(
    getTabs(role, perms, allowedActions)
      .map((tab) => tab.path)
      .filter((path): path is string => Boolean(path)),
  );

  const sections: MoreSection[] = [];
  const loose: MoreItem[] = [];

  for (const entry of getNavItems(role, perms, allowedActions, MOBILE_NAV_FLAGS)) {
    if (isNavGroup(entry)) {
      const items = sortMoreItems(
        entry.children
          .filter((child) => !inTabs.has(child.to) && child.to !== '/settings')
          .map(toMoreItem),
      );
      if (items.length > 0) {
        sections.push({ titleKey: entry.labelKey, items });
      }
      continue;
    }
    if (inTabs.has(entry.to) || entry.to === '/settings') continue;
    loose.push(toMoreItem(entry));
  }

  // AI yordamchi web sidebarida yo'q (u yerda widget). Bildirishnoma
  // AppTopBar qo'ng'irog'ida — «Yana»da takrorlamaymiz.
  loose.push({
    href: '/assistant',
    labelKey: 'assistant.title',
    icon: Sparkles,
  });

  if (loose.length > 0) {
    sections.unshift({
      titleKey: 'mobile.more.frequent',
      items: sortMoreItems(loose),
    });
  }

  return sections;
}

/** Kunlik ish yo'llari — «Yana»da yuqoriroq chiqadi. */
const MORE_PRIORITY: string[] = [
  '/orders/new',
  '/customers',
  '/follow-ups',
  '/intake',
  '/dispatch',
  '/ready-orders',
  '/workshop/wash',
  '/workshop/pack',
  '/warehouse',
  '/finance/income',
  '/finance/expenses',
  '/debtors',
  '/cash-handover',
  '/my-account',
  '/my-cash',
  '/assistant',
  '/services',
  '/users',
  '/reports',
  '/companies',
];

function sortMoreItems(items: MoreItem[]): MoreItem[] {
  return [...items].sort((a, b) => {
    const ai = MORE_PRIORITY.indexOf(a.href);
    const bi = MORE_PRIORITY.indexOf(b.href);
    const ap = ai === -1 ? 500 : ai;
    const bp = bi === -1 ? 500 : bi;
    if (ap !== bp) return ap - bp;
    return a.labelKey.localeCompare(b.labelKey);
  });
}

function toMoreItem(item: NavItem): MoreItem {
  return {
    href: item.to,
    labelKey: item.labelKey,
    icon: item.icon,
    badgeKey: item.badgeKey,
  };
}

export { canAccessMyPay };
