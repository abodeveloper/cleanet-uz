import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { READINESS_HREF, readinessHref } from './readiness-links';
import { readinessMissingText } from './readiness-text';
import type { ReadinessItem } from './types';

/**
 * Drift-guard: bandlar ro'yxati BACKENDDA (`company-readiness.ts`). Frontend
 * uni takrorlaydi (havola, tarjima) — yangi band qo'shilib, bu yerda
 * unutilsa ekranda xom kalit yoki o'lik tugma chiqardi.
 */
describe('ishga tayyorlik — backend bilan sinxronlik', () => {
  const root = join(__dirname, '../../../..');
  const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
  const backend = read('backend/src/common/settings/company-readiness.ts');
  const decl = backend.slice(backend.indexOf('export const READINESS_KEYS'));
  const body = decl.slice(decl.indexOf('= ['));
  const keys = [
    ...body.slice(0, body.indexOf(']')).matchAll(/'([a-z_]+)'/g),
  ].map((m) => m[1]);

  it('har bandning havolasi bor', () => {
    expect(keys.length).toBeGreaterThan(0);
    expect(Object.keys(READINESS_HREF).sort()).toEqual([...keys].sort());
  });

  /** «Sozlash» bosilganda sahifa o'zgarmay qolmasin: manzildagi nom kodda bor. */
  it('havoladagi `focus` maydoni sahifada mavjud', () => {
    const targets: Record<string, [string, string]> = {
      customerPhone: ['components/settings/CustomerContactCard.tsx', 'name="customerPhone"'],
      address: ['components/settings/CustomerContactCard.tsx', 'name="address"'],
      workshopLocation: [
        'components/settings/CustomerContactCard.tsx',
        'focusKey="workshopLocation"',
      ],
      service_rates: ['components/payroll/PayrollRatesTab.tsx', "'service_rates'"],
    };
    const hrefs = [
      ...Object.values(READINESS_HREF),
      readinessHref({ key: 'profile', level: 'review', done: false, missing: ['address'], count: 0 }),
    ];
    const used = hrefs.flatMap((h) => new URLSearchParams(h.split('?')[1]).get('focus') ?? []);
    expect([...used].sort()).toEqual(Object.keys(targets).sort());
    for (const [file, marker] of Object.values(targets)) {
      expect(read(`frontend/src/${file}`), file).toContain(marker);
    }
    expect(read('frontend/src/pages/UsersPage.tsx')).toContain("useUrlAction('add'");
    expect(read('frontend/src/pages/finance/CashboxesPage.tsx')).toContain('useUrlAction("opening"');
  });

  /** Oqibati har majburiy bandda, bir qatorli yozuvi har to'siqda, to'rt tilda. */
  it('majburiy bandning `why`, to‘siqning `line` matni bor', () => {
    const ofLevel = (level: string) =>
      [...backend.matchAll(new RegExp(`item\\(\\s*'([a-z_]+)',\\s*'${level}'`, 'g'))].map((m) => m[1]);
    const blockers = ofLevel('blocker');
    const review = ofLevel('review');
    expect(blockers.length).toBeGreaterThan(0);
    expect(review.length).toBeGreaterThan(0);
    for (const locale of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = read(`frontend/src/i18n/locales/${locale}.ts`);
      const block = src.slice(src.indexOf('\n  readiness: {'), src.indexOf('\n  compensationPlan: {'));
      for (const [group, groupKeys] of [['why', [...blockers, ...review]], ['line', blockers]] as const) {
        const at = block.indexOf(`\n    ${group}: {`);
        const part = block.slice(at, block.indexOf('\n    },', at));
        for (const key of groupKeys) expect(part, `${locale}.${group}`).toContain(`\n      ${key}: '`);
      }
    }
  });

  it('har band to‘rtala tilda nom va izohga ega', () => {
    for (const locale of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = read(`frontend/src/i18n/locales/${locale}.ts`);
      const block = src.slice(src.indexOf('\n  readiness: {'));
      const items = block.slice(block.indexOf('    items: {'));
      for (const key of keys) {
        expect(items, `${locale}: ${key}`).toMatch(
          new RegExp(`\\n      ${key}: \\{\\s+title: .+\\s+hint:`),
        );
      }
    }
  });

  /**
   * Bandni ekrandan qo'lda yopib bo'lmaydi. «Ko'rib chiqdim» tugmasi
   * sozlanmagan bandni bir bosishda yashirib yuborardi — u qaytib kelmasin.
   */
  it('ekranda bandni qo‘lda yopadigan tugma yo‘q', () => {
    for (const rel of [
      'frontend/src/components/readiness/ReadinessCard.tsx',
      'mobile/src/features/dashboard/ReadinessCard.tsx',
      'frontend/src/modules/readiness/api.ts',
    ]) {
      const src = read(rel).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(src, rel).not.toMatch(/useReview|actions\.(un)?review|\.confirm|api\.post/);
    }
    expect(read('backend/src/modules/readiness/readiness.controller.ts')).not.toContain(
      '@Post(',
    );
    for (const locale of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = read(`frontend/src/i18n/locales/${locale}.ts`);
      const block = src.slice(
        src.indexOf('\n  readiness: {'),
        src.indexOf('\n  compensationPlan: {'),
      );
      expect(block, locale).not.toMatch(/\n\s+(confirm|unreview|reviewed): /);
    }
  });

  /**
   * «Sozlangan» ni BAZA aytadi. Defaulti to'g'ri ishlaydigan sozlamalar
   * (ish qoidalari, ish haqi umumiy sozlamalari) ro'yxatda turmaydi —
   * ularda «sozlanmagan» holati yo'q, va ularni yopish uchun tugma yoki
   * «saqlash bosildi» belgisi o'ylab topilmasin.
   */
  it('ro‘yxatda bazadan aniqlab bo‘lmaydigan band yo‘q', () => {
    expect(keys).not.toContain('work_rules');
    expect(keys).not.toContain('payroll_settings');
    for (const rel of [
      'frontend/src/pages/SettingsPage.tsx',
      'frontend/src/modules/auth/api/auth.api.ts',
      'mobile/app/settings/work-rules.tsx',
    ]) {
      expect(read(rel), rel).not.toContain('savedSection');
    }
  });

  it('bo‘sh kassada 0 so‘mni birinchi marta saqlash mumkin', () => {
    expect(
      read('frontend/src/components/finance/MoneyOpeningDialog.tsx'),
    ).toContain('place?.openingConfirmed');
  });
});

describe('readinessMissingText', () => {
  const t = (key: string, params?: Record<string, string | number>) =>
    `${key}${params ? `:${JSON.stringify(params)}` : ''}`;
  const item = (over: Partial<ReadinessItem>): ReadinessItem => ({
    key: 'pay_plans',
    level: 'blocker',
    done: false,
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
    expect(readinessMissingText(item({ key: 'profile' }), t)).toBeNull();
  });

  it('kassalar va aloqa maydoni — NOMI bilan, kod ekranga chiqmaydi', () => {
    const cash = readinessMissingText(
      item({
        key: 'opening_balance',
        missing: ['cash_drawer', 'owner_cash:Abbos', 'Filial'],
        count: 3,
      }),
      t,
    )!;
    expect(cash).toContain('readiness.missing.places');
    expect(cash).toContain('readiness.places.cash_drawer');
    expect(cash).toContain('readiness.places.owner_cash_of');
    expect(cash).toContain('Filial');
    expect(cash).not.toContain('owner_cash:Abbos');
    const profile = readinessMissingText(
      item({ key: 'profile', missing: ['address'] }),
      t,
    )!;
    expect(profile).toContain('readiness.profileFields.address');
    expect(profile).not.toContain('profileFields.phone');
  });

  it('«Bajarilganlar» tepadagi sanoq bilan bir xil — ixtiyoriylarsiz', () => {
    const card = readFileSync(
      join(__dirname, '../../components/readiness/ReadinessCard.tsx'),
      'utf8',
    );
    expect(card).toContain('const done = counted.filter((i) => i.done)');
  });
});

describe('«Ishga tayyorlik» — xato INDAMAY yashirilmaydi', () => {
  it('karta xatoni ko\'rsatadi, javob shakli tekshiriladi', async () => {
    const { readFileSync } = await import('fs');
    const { resolve } = await import('path');
    const root = resolve(__dirname, '..', '..');
    const card = readFileSync(resolve(root, 'components/readiness/ReadinessCard.tsx'), 'utf8');
    const api = readFileSync(resolve(root, 'modules/readiness/api.ts'), 'utf8');
    expect(card.match(/if \(query\.isError\) return/g)).toHaveLength(2);
    expect(card).toContain("t('readiness.loadFailed')");
    // HTML (proksi xatosi) `undefined === undefined` bo'lib karta yo'qolardi.
    expect(api).toContain('Array.isArray(r.data.items)');
  });
});
