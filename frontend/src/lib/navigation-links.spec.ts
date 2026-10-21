import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAddressSearchLink,
  buildNavigatorAppLink,
  buildPlaceLink,
  buildRouteLink,
  resolveNavigationApp,
} from './geocode';

describe('navigatsiya havolalari', () => {
  it('noma’lum qiymat — Yandex (default)', () => {
    expect(resolveNavigationApp(undefined)).toBe('yandex');
    expect(resolveNavigationApp('apple')).toBe('yandex');
    expect(resolveNavigationApp('google')).toBe('google');
  });

  it('yo‘nalish', () => {
    expect(buildRouteLink(41.3, 69.28, 'yandex')).toBe(
      'https://yandex.uz/maps/?rtext=~41.3,69.28&rtt=auto',
    );
    expect(buildRouteLink(41.3, 69.28, 'google')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=41.3,69.28',
    );
  });

  it('Yandex nuqtasida avval uzunlik, keyin kenglik', () => {
    expect(buildPlaceLink(41.3, 69.28, 'yandex')).toContain('pt=69.28,41.3');
  });

  it('manzil kodlanadi', () => {
    expect(buildAddressSearchLink(' Chilonzor 12 ', 'yandex')).toBe(
      'https://yandex.uz/maps/?text=Chilonzor%2012',
    );
  });

  it('Navigator ilovasi faqat Yandex’da', () => {
    expect(buildNavigatorAppLink(41.3, 69.28, 'yandex')).toBe(
      'yandexnavi://build_route_on_map?lat_to=41.3&lon_to=69.28',
    );
    expect(buildNavigatorAppLink(41.3, 69.28, 'google')).toBeNull();
  });
});

/**
 * Guard: xodim ekranlarida xarita ilovasi havolasi QOTIRILMASIN — hammasi
 * korxona sozlamasidan (`buildRouteLink` / `buildPlaceLink`). Ilgari
 * Google manzili to'rt joyda qo'lda yozilgan edi. Mijozning Mini App'i
 * (`pages/customer-app`) bundan mustasno — u korxona xodimi emas.
 */
describe('qotirilgan xarita havolasi yo‘q', () => {
  const SRC = join(__dirname, '..');
  const MOBILE = join(__dirname, '..', '..', '..', 'mobile', 'src');
  function walk(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (name === 'node_modules') continue;
      if (statSync(full).isDirectory()) out.push(...walk(full));
      else if (/\.tsx?$/.test(name) && !/\.spec\./.test(name)) out.push(full);
    }
    return out;
  }
  it('google.com/maps va yandex.*/maps faqat geocode.ts da', () => {
    const offenders = [...walk(SRC), ...walk(MOBILE)]
      .filter((f) => !f.endsWith(join('lib', 'geocode.ts')))
      .filter((f) => !f.includes(join('pages', 'customer-app')))
      .filter((f) => /google\.com\/maps|maps\.google\.com|yandex\.(uz|ru|com)\/maps/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(join(SRC, '..', '..'), f));
    expect(offenders).toEqual([]);
  });
});
