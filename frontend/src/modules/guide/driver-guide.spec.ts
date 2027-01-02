import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCALES, resources } from '@/i18n';
import { getNestedValue } from '@/i18n/utils';
import { translateIn } from '@/i18n/translate';
import { currentDriverGuide, DRIVER_GUIDE } from './driver-guide';
import { renderGuideKnowledgeFile } from './guide-knowledge-file';
import { guidePlainText, guideStepText, guideTextParts } from './guide-text';

const SRC = resolve(__dirname, '../..');
const BACKEND_FILE = resolve(
  SRC,
  '../../backend/src/modules/ai-assistant/knowledge/driver-guide.generated.ts',
);
const steps = DRIVER_GUIDE.flatMap((s) => s.steps.map((step) => ({ s, step })));
const value = (locale: string, key: string) =>
  getNestedValue((resources as Record<string, unknown>)[locale] as Record<string, unknown>, key);

/**
 * HAYDOVCHI sahifalaridan import orqali yetib boriladigan fayllar. Kalit lug'atda
 * borligi yetmaydi: «Ishga keldim — belgilash» hech qayerda chizilmas, lekin
 * yo'riqnomaga yozilgan edi (2027-01-02).
 */
const DRIVER_PAGES = ['pages/TasksPage.tsx', 'pages/DriverMyCashPage.tsx', 'lib/role-access.ts'];

function liveSources(): string[] {
  const asFile = (base: string) =>
    [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (p) => existsSync(p) && statSync(p).isFile(),
    );
  const seen = new Map<string, string>();
  const queue = DRIVER_PAGES.map((p) => resolve(SRC, p));
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file) || !/\.tsx?$/.test(file)) continue;
    const raw = readFileSync(file, 'utf8');
    // `const B = "dispatch.breakdown"` → `${B}.fixed` to'liq kalitga aylansin.
    const text = [...raw.matchAll(/const (\w+) = ['"]([\w.]+)['"];/g)].reduce(
      (acc, [, name, v]) => acc.replaceAll(`\${${name}}`, v),
      raw,
    );
    seen.set(file, text);
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"]([@.][^'"]*)['"]/g)) {
      const base = m[1].startsWith('@/') ? resolve(SRC, m[1].slice(2)) : resolve(dirname(file), m[1]);
      const next = asFile(base);
      if (next) queue.push(next);
    }
  }
  // Yo'riqnomaning o'zi va tarjimalar dalil emas.
  return [...seen].filter(([f]) => !/\/modules\/guide\/|\/i18n\/locales\//.test(f)).map(([, text]) => text);
}

describe('haydovchi yo‘riqnomasi', () => {
  it('har qadam matni to‘rt tilda bor va nomlari bir xil', () => {
    for (const { value: locale } of LOCALES.map((l) => (typeof l === 'string' ? { value: l } : l)))
      for (const { s, step } of steps) {
        const where = `${locale} ${s.id}.${step.key}`;
        expect(value(locale, `driverGuide.scenarios.${s.id}.title`), where).toBeTruthy();
        const text = value(locale, `driverGuide.scenarios.${s.id}.${step.key}`);
        expect(typeof text, where).toBe('string');
        const used = [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        expect(used, where).toEqual(Object.keys(step.names ?? {}).sort());
        for (const key of Object.values(step.names ?? {})) {
          expect(typeof value(locale, key), `${where}: ${key}`).toBe('string');
        }
      }
  });

  it('aytilgan har tugma haydovchi ekranida chiziladi', () => {
    const live = liveSources().join('\n');
    // `t(`dispatch.returnReason.${r}`)` — o'zgaruvchili kalit ham hisoblanadi.
    const dynamic = [...live.matchAll(/`([\w.]+\.)\$\{[^}]+\}((?:\.\w+)*)`/g)].map(
      (m) => [m[1], m[2]] as const,
    );
    const drawn = (key: string) =>
      [`'${key}'`, `"${key}"`, `\`${key}\``].some((k) => live.includes(k)) ||
      dynamic.some(
        ([pre, post]) =>
          key.startsWith(pre) && key.endsWith(post) &&
          /^\w+$/.test(key.slice(pre.length, key.length - post.length)),
      );
    const keys = new Set(steps.flatMap(({ step }) => Object.values(step.names ?? {})));
    expect([...keys].filter((k) => !drawn(k))).toEqual([]);
    // Dalil: o'lik `DriverFlowBar` dagi tugma «chizilgan» deb sanalmaydi.
    expect(drawn('tasks.driver.nowScreen.startTrip')).toBe(false);
    expect(drawn('dispatch.duty.startAttendance')).toBe(false);
  });

  it('tugma nomi tugmaning o‘zidan olinadi, soni tashlanadi', () => {
    const t = (key: string, p?: Record<string, string>) => translateIn('uz-Latn', key, p);
    const back = DRIVER_GUIDE.find((s) => s.id === 'back')!;
    const text = guideStepText(t, 'driverGuide.scenarios.back', back.steps[0]);
    expect(guidePlainText(text)).toBe('«Mashinadagilarni topshirish»ni bosing.');
    expect(guideTextParts(text)[0]).toEqual({ text: '«Mashinadagilarni topshirish»', strong: true });
  });

  it('AI bilimi shu matndan yangi yaratilgan (npm run gen:guide)', () => {
    expect(readFileSync(BACKEND_FILE, 'utf8')).toBe(renderGuideKnowledgeFile());
  });

  it('hozirgi holat: buzilish va to‘xtash bosqichdan oldin turadi', () => {
    const at = (p: Partial<Parameters<typeof currentDriverGuide>[0]>) =>
      currentDriverGuide({ broken: false, paused: false, step: 'route', leg: 'pickup', ...p });
    expect(at({ broken: true, paused: true })).toBe('broken');
    expect(at({ paused: true })).toBe('pause');
    expect(at({ step: 'off' })).toBe('start');
    expect(at({ step: 'load' })).toBe('load');
    expect(at({})).toBe('pickup');
    expect(at({ step: 'road', leg: 'delivery' })).toBe('deliver');
    expect(at({ step: 'return' })).toBe('back');
    expect(at({ step: 'done', leg: null })).toBe('end');
    expect(at({ step: null })).toBeNull();
  });
});
