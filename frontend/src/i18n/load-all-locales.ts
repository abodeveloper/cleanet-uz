import { ensureLocale, LOCALES } from './resources';

/**
 * Vitest `setupFiles`: ilovada til birinchi chizishdan oldin yuklanadi, testda
 * esa hech kim yuklamaydi. Busiz sana testlari yiqilardi, `resources` ni
 * aylanib chiqadigan guardlar esa hech narsa tekshirmay yashil bo'lardi.
 */
await Promise.all(LOCALES.map(ensureLocale));
