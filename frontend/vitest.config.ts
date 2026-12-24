import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Vitest alohida konfiguratsiyada: `vitest` o'zi bilan birga vite 7 ni olib
 * yuradi, loyiha esa vite 8 da. Bitta faylda ikkalasi to'qnashib, plagin
 * tiplari mos kelmay qolardi. Plagin bu yerda kerak emas — testlar React
 * komponentini chizmaydi.
 */
export default defineConfig({
  // `@` aliasi — ulashilgan util'lar (masalan `order-activity.ts`) uni
  // ishlatadi, ularni haqiqatan chaqirib tekshirish uchun kerak.
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['src/i18n/load-all-locales.ts'],
    // Qo'riqchi testlar butun `src` ni o'qiydi. Serverda (2 yadro) sayt yig'ilayotganda
    // backend ham yig'iladi — standart 5 soniyaga sig'may, deploy yiqilardi (2026-12-24).
    testTimeout: 30_000,
  },
});
