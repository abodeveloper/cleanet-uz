import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canAccessRoute } from '@/lib/role-access';
import type { UserRole } from '@/stores/auth-store';

/**
 * Marshrut guardiga uzatilgan yo'l HAQIQIY marshrut bilan bir xil javob
 * bersin.
 *
 * `<GuardedPage path="...">` guardga QO'LDA yozilgan satrni beradi, ya'ni u
 * marshrutdan ajralib ketishi mumkin. Aynan shu sababdan barcha hisobot
 * sahifalari `/reports` bilan qo'riqlanar va `canAccessRoute` dagi
 * `/reports/workforce` (kassirga ham ochiq) hamda `/reports/finance` (faqat
 * rahbar) shoxlariga UMUMAN yetib borilmasdi: kassir menyudagi bandni bosib
 * «ruxsat yo'q» ga tushar, menejer esa moliya hisobotini ochib olardi.
 *
 * Qisqartirilgan yo'lning o'zi xato emas (`/finance/income` → `/finance` —
 * `canAccessRoute` da alohida shoxi yo'q). Shuning uchun tekshiruv satrlarni
 * emas, NATIJANI solishtiradi: har rol uchun ikkala yo'l bir xil javob
 * bersin.
 */
const ROLES: UserRole[] = [
  'super_admin',
  'company_admin',
  'manager',
  'operator',
  'cashier',
  'driver',
  'on_site_washer',
  'washer',
  'packager',
];

const APP_SOURCE = readFileSync(
  join(__dirname, 'App.tsx'),
  'utf8',
);

/** `orders/:orderId/items/:itemId` → `/orders/x/items/x` */
function concreteRoute(routePath: string): string {
  return `/${routePath}`.replace(/:[^/]+/g, 'x');
}

function guardedRoutes(): Array<{ route: string; guard: string }> {
  const re =
    /<Route\s+path="([^"]+)"\s+element=\{<GuardedPage\s+path="([^"]+)"/g;
  const found: Array<{ route: string; guard: string }> = [];
  for (const m of APP_SOURCE.matchAll(re)) {
    found.push({ route: m[1], guard: m[2] });
  }
  return found;
}

describe('GuardedPage yo‘llari marshrutlar bilan sinxron', () => {
  it('App.tsx dan guardlangan marshrutlar topiladi', () => {
    // Regex App.tsx formatiga bog'liq — hech nima topilmasa test o'lik
    // qoladi va hech narsani tekshirmasdan yashil bo'lardi.
    expect(guardedRoutes().length).toBeGreaterThan(20);
  });

  it('guard yo‘li marshrut bilan bir xil ruxsat beradi', () => {
    const drift: string[] = [];

    for (const { route, guard } of guardedRoutes()) {
      const real = concreteRoute(route);
      for (const role of ROLES) {
        const viaRoute = canAccessRoute(role, real);
        const viaGuard = canAccessRoute(role, guard);
        if (viaRoute !== viaGuard) {
          drift.push(
            `${role}: "${real}" → ${viaRoute}, guard "${guard}" → ${viaGuard}`,
          );
        }
      }
    }

    expect(drift).toEqual([]);
  });
});
