import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCALES, resources } from '@/i18n';
import { getNestedValue } from '@/i18n/utils';
import { translateIn } from '@/i18n/translate';
import { canAccessRoute } from '@/lib/role-access';
import { currentDriverGuide } from './driver-guide';
import { renderGuideKnowledgeFile } from './guide-knowledge-file';
import { guidePlainText, guideStepText, guideTextParts } from './guide-text';
import { STAFF_GUIDES, type StaffGuide, type StaffGuideName } from './staff-guides';
import { guideForRoutes } from './types';
import { guideForNeeds, WORKER_GUIDE } from './worker-guide';

const SRC = resolve(__dirname, '../..');
const BACKEND_FILE = resolve(
  SRC,
  '../../backend/src/modules/ai-assistant/knowledge/staff-guide.generated.ts',
);

/** Shu lavozim ochadigan sahifalar: aytilgan tugma SHULARDA chizilishi shart. */
const PAGES: Record<StaffGuideName, string[]> = {
  driver: ['pages/TasksPage.tsx', 'pages/DriverMyCashPage.tsx'],
  worker: ['pages/WorkshopLinePage.tsx', 'pages/IntakePage.tsx', 'pages/DispatchPage.tsx'],
  operator: [
    'pages/dashboard/OperatorHome.tsx',
    'pages/OrderRequestsPage.tsx',
    'pages/CreateOrderPage.tsx',
    'pages/ReadyOrdersPage.tsx',
    'pages/FollowUpsPage.tsx',
    'pages/OrderDetailPage.tsx',
  ],
  cashier: [
    'pages/dashboard/CashierDashboard.tsx',
    'pages/CashHandoverPage.tsx',
    'pages/PaydayPage.tsx',
    'pages/DebtorsPage.tsx',
    'pages/OrderDetailPage.tsx',
    'pages/finance/CashClosePage.tsx',
    'pages/finance/ClosedDaysPage.tsx',
    'pages/finance/CashboxesPage.tsx',
    'pages/finance/ExpensesPage.tsx',
    'pages/finance/WaiversPage.tsx',
    'pages/me/MyAccountSelfPage.tsx',
  ],
  manager: [
    'pages/dashboard/ManagerDashboard.tsx',
    'pages/leads/LeadOverviewPage.tsx',
    'pages/WorkshopOverviewPage.tsx',
    'pages/operations/OperationsLogisticsPage.tsx',
    'pages/AttendancePage.tsx',
    'pages/FollowUpsPage.tsx',
    'pages/LossesPage.tsx',
    'pages/UserDetailPage.tsx',
    'pages/SettingsPage.tsx',
  ],
  owner: [
    'pages/dashboard/AdminDashboard.tsx',
    'pages/InsightsPage.tsx',
    'pages/CashHandoverPage.tsx',
    'pages/PaydayPage.tsx',
    'pages/UsersPage.tsx',
    'pages/ServicesPage.tsx',
    'pages/SettingsPage.tsx',
    'pages/finance/CashClosePage.tsx',
    'pages/finance/ClosedDaysPage.tsx',
    'pages/finance/CashboxesPage.tsx',
    'pages/finance/CashboxDetailPage.tsx',
    'pages/finance/ExpensesPage.tsx',
    'pages/finance/OwnerAccountPage.tsx',
  ],
};

const guides = Object.entries(STAFF_GUIDES) as [StaffGuideName, StaffGuide][];
const stepsOf = (g: StaffGuide) => g.scenarios.flatMap((s) => s.steps.map((step) => ({ s, step })));
const value = (locale: string, key: string) =>
  getNestedValue((resources as Record<string, unknown>)[locale] as Record<string, unknown>, key);
const t = (key: string, p?: Record<string, string>) => translateIn('uz-Latn', key, p);

/** `const S = \`${L}.solve\`` → to'liq kalit: aks holda `${S}.action.newTime` topilmasdi. */
function withConstants(raw: string, shared: ReadonlyMap<string, string>): string {
  const known = new Map(shared);
  const fill = (s: string) => s.replace(/\$\{(\w+)\}/g, (all, name: string) => known.get(name) ?? all);
  for (const [, name, v] of raw.matchAll(/const (\w+) = ['"`]([\w.${}]+)['"`]/g)) {
    const full = fill(v);
    if (!full.includes('$')) known.set(name, full);
  }
  return fill(raw);
}

/** Boshqa fayldan import qilinadigan kalit boshi (`export const L`). Bir nomli ikkitasi bo'lsa — hisobga olinmaydi. */
function exportedPrefixes(files: Iterable<string>): Map<string, string> {
  const found = new Map<string, string | null>();
  for (const raw of files)
    for (const [, name, v] of raw.matchAll(/export const (\w+) = ['"]([\w]+(?:\.\w+)+)['"]/g))
      found.set(name, found.has(name) && found.get(name) !== v ? null : v);
  return new Map([...found].filter((e): e is [string, string] => e[1] !== null));
}

/**
 * Berilgan sahifalardan import orqali yetib boriladigan fayllar. Kalit lug'atda
 * borligi yetmaydi: «Ishga keldim — belgilash» hech qayerda chizilmas, lekin
 * yo'riqnomaga yozilgan edi (2027-01-02).
 */
function liveSources(pages: string[]): string {
  const asFile = (base: string) =>
    [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (p) => existsSync(p) && statSync(p).isFile(),
    );
  const seen = new Map<string, string>();
  const queue = [...pages, 'lib/role-access.ts'].map((p) => resolve(SRC, p));
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file) || !/\.tsx?$/.test(file)) continue;
    const raw = readFileSync(file, 'utf8');
    seen.set(file, raw);
    for (const m of raw.matchAll(/(?:from|import)\s*\(?\s*['"]([@.][^'"]*)['"]/g)) {
      const base = m[1].startsWith('@/') ? resolve(SRC, m[1].slice(2)) : resolve(dirname(file), m[1]);
      const next = asFile(base);
      if (next) queue.push(next);
    }
  }
  const shared = exportedPrefixes(seen.values());
  // Yo'riqnomaning o'zi va tarjimalar dalil emas.
  return [...seen]
    .filter(([f]) => !/\/modules\/guide\/|\/i18n\/locales\//.test(f))
    .map(([, raw]) => withConstants(raw, shared))
    .join('\n');
}

function drawnIn(live: string): (key: string) => boolean {
  // `t(`dispatch.returnReason.${r}`)` — o'zgaruvchili kalit ham hisoblanadi.
  const dynamic = [...live.matchAll(/`([\w.]+\.)\$\{[^}]+\}((?:\.\w+)*)`/g)].map((m) => [m[1], m[2]] as const);
  return (key) =>
    [`'${key}'`, `"${key}"`, `\`${key}\``].some((k) => live.includes(k)) ||
    dynamic.some(
      ([pre, post]) =>
        key.startsWith(pre) &&
        key.endsWith(post) &&
        /^\w+$/.test(key.slice(pre.length, key.length - post.length)),
    );
}

describe.each(guides)('yo‘riqnoma: %s', (name, guide) => {
  it('har qadam matni hamma tilda bor va nomlari bir xil', () => {
    for (const locale of LOCALES)
      for (const { s, step } of stepsOf(guide)) {
        const where = `${locale} ${s.id}.${step.key}`;
        expect(value(locale, `${guide.root}.scenarios.${s.id}.title`), where).toBeTruthy();
        const text = value(locale, `${guide.root}.scenarios.${s.id}.${step.key}`);
        expect(typeof text, where).toBe('string');
        const used = [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        expect(used, where).toEqual(Object.keys(step.names ?? {}).sort());
        for (const key of Object.values(step.names ?? {})) {
          expect(typeof value(locale, key), `${where}: ${key}`).toBe('string');
        }
      }
  });

  it('aytilgan har tugma shu lavozim sahifasida chiziladi', () => {
    const drawn = drawnIn(liveSources(PAGES[name]));
    const keys = new Set(stepsOf(guide).flatMap(({ step }) => Object.values(step.names ?? {})));
    expect([...keys].filter((k) => !drawn(k))).toEqual([]);
    // Dalil: o'lik tugma va hech qayerda chizilmaydigan kalit «chizilgan» deb sanalmaydi.
    expect(drawn('tasks.driver.nowScreen.startTrip')).toBe(false);
    expect(drawn('dispatch.duty.startAttendance')).toBe(false);
  });

  it('har holatning ikonkasi bor', () => {
    expect(guide.scenarios.filter((s) => !guide.icons[s.id]).map((s) => s.id)).toEqual([]);
  });
});

describe('yo‘riqnoma matni', () => {
  it('tugma nomi tugmaning o‘zidan olinadi, soni tashlanadi', () => {
    const back = STAFF_GUIDES.driver.scenarios.find((s) => s.id === 'back')!;
    const text = guideStepText(t, 'driverGuide.scenarios.back', back.steps[0]);
    expect(guidePlainText(text)).toBe('«Mashinadagilarni topshirish»ni bosing.');
    expect(guideTextParts(text)[0]).toEqual({ text: '«Mashinadagilarni topshirish»', strong: true });
  });

  it('nomning ichida qo‘shtirnoq bo‘lsa, ikkinchisi qo‘yilmaydi', () => {
    const undo = WORKER_GUIDE.find((s) => s.id === 'undo')!;
    const text = guidePlainText(guideStepText(t, 'workerGuide.scenarios.undo', undo.steps[1]));
    expect(text).toContain('«Yuvildi»ni bekor qilish');
    expect(text).not.toContain('««');
  });

  it('AI bilimi shu matndan yangi yaratilgan (npm run gen:guide)', () => {
    expect(readFileSync(BACKEND_FILE, 'utf8')).toBe(renderGuideKnowledgeFile());
  });
});

describe('kimga nima ko‘rinadi', () => {
  const ids = (...can: Parameters<typeof guideForNeeds>[1] extends ReadonlySet<infer N> ? N[] : never) =>
    guideForNeeds(WORKER_GUIDE, new Set(can));

  it('faqat yuvadigan xodimga qadoqlash va ruxsatsiz sahifa holatlari chiqmaydi', () => {
    const washer = ids('wash');
    expect(washer.map((s) => s.id)).toEqual(['first', 'washStart', 'washDone', 'together', 'undo', 'label', 'pay']);
    expect(washer.find((s) => s.id === 'undo')!.steps.map((s) => s.key)).toEqual(['washStart', 'washDone']);
    expect(washer.find((s) => s.id === 'together')!.steps.map((s) => s.key)).toEqual(['joinWash', 'share']);
  });

  it('ruxsat berilsa, qabul va berish qo‘shiladi', () => {
    const all = ids('wash', 'pack', 'work', 'intake', 'dispatch');
    expect(all).toHaveLength(WORKER_GUIDE.length);
    expect(ids('pack', 'dispatch').map((s) => s.id)).toContain('dispatch');
    expect(ids('pack', 'dispatch').map((s) => s.id)).not.toContain('intake');
  });

  it.each([
    ['operator', 'operator'],
    ['cashier', 'cashier'],
    ['manager', 'manager'],
    ['owner', 'company_admin'],
  ] as const)('%s: yo‘riqnomadagi har sahifa unga ochiq', (name, role) => {
    const { scenarios } = STAFF_GUIDES[name];
    const open = guideForRoutes(scenarios, (path) => canAccessRoute(role, path, undefined, ['loss_resolve']));
    expect(open.map((s) => s.id)).toEqual(scenarios.map((s) => s.id));
  });

  it('menejerga huquq berilmagan bo‘lsa, «Buyum topilmayapti» chiqmaydi', () => {
    const open = guideForRoutes(STAFF_GUIDES.manager.scenarios, (path) => canAccessRoute('manager', path, undefined, []));
    expect(open.map((s) => s.id)).not.toContain('missing');
    expect(open).toHaveLength(STAFF_GUIDES.manager.scenarios.length - 1);
  });

  it('haydovchi: buzilish va to‘xtash bosqichdan oldin turadi', () => {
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
