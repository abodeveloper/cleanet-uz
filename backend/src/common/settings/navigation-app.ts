/**
 * Xodimning «Yo'l» va «Xaritada ochish» tugmalari qaysi ilovani ochadi.
 *
 * Bu Cleanet ICHIDAGI xarita emas (u OpenStreetMap), faqat tashqi ilovaga
 * havola — shuning uchun kalit, limit va pullik litsenziya kerak emas.
 *
 * Default `yandex` — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB
 * qilingan istisno (foydalanuvchi bilan kelishilgan): O'zbekistonda
 * haydovchilar asosan Yandex Navigator / Xaritalarni ishlatadi. Ilgari
 * tugmalar Google Maps'ni ochardi.
 */
export const NAVIGATION_APPS = ['yandex', 'google'] as const;

export type NavigationApp = (typeof NAVIGATION_APPS)[number];

export const DEFAULT_NAVIGATION_APP: NavigationApp = 'yandex';

/** Noma'lum yoki bo'sh qiymat — default. */
export function sanitizeNavigationApp(value: unknown): NavigationApp {
  return NAVIGATION_APPS.includes(value as NavigationApp)
    ? (value as NavigationApp)
    : DEFAULT_NAVIGATION_APP;
}
