import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { READINESS_HREF, READINESS_REVIEWABLE } from './readiness-links';
import { readinessMissingText } from './readiness-text';
import type { ReadinessItem } from './types';

/**
 * Drift-guard: bandlar ro'yxati BACKENDDA (`company-readiness.ts`). Frontend
 * uni takrorlaydi (havola, «ko'rib chiqdim» tugmasi, tarjima) — yangi band
 * qo'shilib, bu yerda unutilsa ekranda xom kalit yoki o'lik tugma chiqardi.
 */
describe('ishga tayyorlik — backend bilan sinxronlik', () => {
  const root = join(__dirname, '../../../..');
  const backend = readFileSync(
    join(root, 'backend/src/common/settings/company-readiness.ts'),
    'utf8',
  );
  const list = (name: string) => {
    const decl = backend.slice(backend.indexOf(`export const ${name}`));
    // Tip yozuvidagi `[]` dan keyin — qiymat massivining o'zi.
    const body = decl.slice(decl.indexOf('= ['));
    return [...body.slice(0, body.indexOf(']')).matchAll(/'([a-z_]+)'/g)].map(
      (m) => m[1],
    );
  };
  const keys = list('READINESS_KEYS');

  it('har bandning havolasi bor', () => {
    expect(keys.length).toBeGreaterThan(0);
    expect(Object.keys(READINESS_HREF).sort()).toEqual([...keys].sort());
  });

  it('«ko‘rib chiqdim» ro‘yxati backend bilan bir xil', () => {
    expect([...READINESS_REVIEWABLE].sort()).toEqual(
      list('READINESS_REVIEWABLE').sort(),
    );
  });

  it('har band to‘rtala tilda nom va izohga ega', () => {
    for (const locale of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = readFileSync(
        join(root, `frontend/src/i18n/locales/${locale}.ts`),
        'utf8',
      );
      const block = src.slice(src.indexOf('\n  readiness: {'));
      const items = block.slice(block.indexOf('    items: {'));
      for (const key of keys) {
        expect(items, `${locale}: ${key}`).toMatch(
          new RegExp(`\\n      ${key}: \\{\\s+title: .+\\s+hint: `),
        );
      }
    }
  });
});

describe('readinessMissingText', () => {
  const t = (key: string, params?: Record<string, string | number>) =>
    `${key}${params ? `:${JSON.stringify(params)}` : ''}`;
  const item = (over: Partial<ReadinessItem>): ReadinessItem => ({
    key: 'pay_plans',
    level: 'blocker',
    done: false,
    reviewed: false,
    missing: [],
    count: 0,
    ...over,
  });

  it('ismlar sanaladi, ko‘p bo‘lsa «va yana N ta»', () => {
    expect(readinessMissingText(item({ missing: ['Ali', 'Vali'] }), t)).toContain(
      'Ali, Vali',
    );
    const many = readinessMissingText(
      item({ missing: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }),
      t,
    );
    expect(many).toContain('readiness.missing.more');
    expect(many).toContain('\\"count\\":2');
  });

  it('kassalar — son bilan, yetishmovchilik yo‘q bo‘lsa matn yo‘q', () => {
    expect(
      readinessMissingText(item({ key: 'opening_balance', count: 2 }), t),
    ).toContain('"count":2');
    expect(readinessMissingText(item({ key: 'work_rules' }), t)).toBeNull();
  });
});
