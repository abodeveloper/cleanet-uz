import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  compactAmount,
  incentivePeriodLabel,
  nextTierSelfAmount,
  tierLadder,
  progressMarkers,
  progressRatio,
  teamPool,
  ruleState,
  selfLadder,
  selfOutlook,
  selfStep,
  selfStatus,
  upcomingKind,
} from './progress';
import type { IncentiveProgress, IncentiveRule, IncentiveVersion } from './types';

/**
 * Rag'bat ekranlari — progress mantiqi va xodim/rahbar ko'radigan joylar.
 */
const progress = (p: Partial<IncentiveProgress>): IncentiveProgress => ({
  ruleId: 'r',
  name: 'Kunlik jamoa rejasi',
  metric: 'washed_area',
  unit: 'sqm',
  scope: 'team',
  period: 'day',
  rewardKind: 'per_unit',
  periodFrom: '2026-09-25',
  periodTo: '2026-09-25',
  selfEstimate: 0,
  dayKey: '2026-09-25',
  tiers: [{ threshold: 400, reward: 200 }],
  minMeasure: 30,
  rewardMode: 'flat',
  rate: 0,
  steps: [{ threshold: 400, reward: 200, minimum: 0, rate: 200, reached: false }],
  pool: 0,
  teamTotal: 0,
  contributors: 0,
  average: 0,
  minimum: 0,
  reached: null,
  next: { threshold: 400, reward: 200 },
  remaining: 400,
  eligible: true,
  self: 0,
  ...p,
});

const version = (active: boolean): IncentiveVersion => ({
  id: 'v',
  effectiveFrom: '2026-09-25',
  active,
  tiers: [{ threshold: 400, reward: 200 }],
  minMeasure: 30,
  rewardMode: 'flat',
  createdAt: '',
});

describe('rag‘bat — progress', () => {
  it('chiziq keyingi pog‘onaga nisbatan, 100% dan oshmaydi', () => {
    expect(progressRatio(progress({ teamTotal: 320 }))).toBeCloseTo(0.8);
    expect(
      progressRatio(
        progress({ teamTotal: 450, reached: { threshold: 400, reward: 200 }, next: null }),
      ),
    ).toBe(1);
  });

  it('xodim birinchi pog‘ona minimumiga yetdimi va yana qancha kerak', () => {
    const steps = [{ threshold: 400, reward: 200, minimum: 48, rate: 200, reached: false }];
    expect(selfStatus(progress({ self: 35, steps }))).toEqual({ meets: false, missing: 13 });
    expect(selfStatus(progress({ self: 50, steps })).meets).toBe(true);
    // Hali yuvmagan xodim «yetdi» deb ko'rinmasin.
    expect(selfStatus(progress({ self: 0 })).meets).toBe(false);
  });

  it('qat‘iy minimum: 70 m² — jamoa yetgan eng yuqori pog‘ona, 20 m² — oddiy tarif', () => {
    const tiers = [
      { threshold: 400, reward: 200 },
      { threshold: 600, reward: 400 },
    ];
    const base = {
      tiers,
      teamTotal: 600,
      reached: tiers[1]!,
      next: null,
      rate: 400,
      minimum: 30,
      steps: [
        { threshold: 400, reward: 200, minimum: 30, rate: 200, reached: true },
        { threshold: 600, reward: 400, minimum: 30, rate: 400, reached: true },
      ],
    };
    const ok = progress({ ...base, self: 70 });
    expect(selfStep(ok)?.threshold).toBe(600);
    expect(selfOutlook(ok)).toEqual({
      now: { amount: 28_000, rate: 400, threshold: 600 },
      goal: null,
      belowMinimum: false,
    });
    const low = progress({ ...base, self: 20 });
    expect(selfOutlook(low).belowMinimum).toBe(true);
    expect(selfLadder(low).map((r) => [r.state, r.selfMissing])).toEqual([
      ['selfShort', 10],
      ['selfShort', 10],
    ]);
  });

  it('reja hali bajarilmagan: maqsad — birinchi pog‘ona, jamoaga qancha qolgani', () => {
    const p = progress({
      self: 150,
      teamTotal: 330,
      steps: [{ threshold: 400, reward: 200, minimum: 80, rate: 200, reached: false }],
    });
    expect(selfOutlook(p).now).toBeNull();
    expect(selfOutlook(p).goal).toEqual({ amount: 30_000, rate: 200, threshold: 400 });
    expect(selfLadder(p)[0]).toMatchObject({ state: 'teamShort', teamMissing: 70 });
  });

  it('jamoa yetdi, xodim birinchi minimumga ham yetmadi', () => {
    const p = progress({
      self: 30,
      teamTotal: 400,
      reached: { threshold: 400, reward: 200 },
      steps: [{ threshold: 400, reward: 200, minimum: 48, rate: 200, reached: true }],
    });
    expect(selfOutlook(p).belowMinimum).toBe(true);
  });

  it('jamoa puli — backend bilan bir xil (500 m²)', () => {
    const two = [
      { threshold: 400, reward: 200 },
      { threshold: 600, reward: 400 },
    ];
    expect(teamPool(500, two, 'bracket')).toBe(120_000);
    expect(teamPool(500, two, 'flat')).toBe(100_000);
    expect(teamPool(500, two, 'excess')).toBe(20_000);
    expect(teamPool(399, two, 'bracket')).toBe(0);
  });

  it('qoida holati va kelgusi o‘zgarish turi', () => {
    const rule = (current: IncentiveVersion | null, archivedAt: string | null = null) =>
      ({ current, upcoming: [], archivedAt }) as unknown as IncentiveRule;
    expect(ruleState(rule(version(true)))).toBe('active');
    expect(ruleState(rule(version(false)))).toBe('paused');
    expect(ruleState(rule(null))).toBe('notStarted');
    expect(ruleState(rule(version(true), '2026-09-01'))).toBe('archived');
    expect(upcomingKind(version(true), version(false))).toBe('paused');
    expect(upcomingKind(version(false), version(true))).toBe('resumed');
  });
});

describe('rag‘bat — ekranlar (manba guard)', () => {
  const src = (...p: string[]) => readFileSync(join(__dirname, '..', '..', ...p), 'utf8');
  const mobile = (...p: string[]) =>
    readFileSync(join(__dirname, '..', '..', '..', '..', 'mobile', ...p), 'utf8');

  it('progress xodim eng ko‘p qaraydigan joylarda', () => {
    // Ish navbati — asosiy ish joyi: to'liq karta emas, ixcham LENTA (navbat
    // ekrandan surilib ketmasin).
    const queue = src('pages', 'WorkshopLinePage.tsx');
    expect(queue).toContain('<IncentiveStrip');
    expect(queue).not.toContain('<IncentiveProgressCard');
    // Xodim bosh sahifasida — bir qatorli «Bugun» xulosasi; to'liq kartalar
    // «Natijalarim → Rag'bat» da (bosh sahifa to'lib ketardi).
    const washer = src('pages', 'dashboard', '_components', 'MyResultSection.tsx');
    expect(washer).toContain('<MyTodayCard');
    expect(washer).not.toContain('<IncentiveProgressCard');
    expect(src('pages', 'MyWorkPage.tsx')).toContain('<IncentiveProgressCard');
    // Rahbarga — xodim kartasi emas, ixcham XULOSA (kuzatuv, ish navbati emas):
    // katta kartalar «Moliya» ni ekrandan surib yuborardi.
    const admin = src('pages', 'dashboard', 'AdminDashboard.tsx');
    expect(admin).toContain('<IncentiveDashboardSummary');
    expect(admin).not.toContain('<IncentiveProgressCard');
    expect(mobile('src', 'features', 'dashboard', 'WasherDashboard.tsx')).toContain('<MyTodayCard');
    expect(mobile('app', '(tabs)', 'my-work.tsx')).toContain('<IncentiveProgressCard');
    expect(mobile('src', 'features', 'orders', 'WorkshopLocationsScreen.tsx')).toContain(
      '<IncentiveStrip',
    );
  });

  it('hisob tarixida rag‘bat — o‘z kunida alohida «Rag‘bat» qatori, buyurtma ishida emas', () => {
    const web = src('components', 'payroll', 'AccountStatementView.tsx');
    expect(web).toContain("t('payroll.statement.rows.incentive')");
    expect(web).toContain('row.incentive ? Trophy');
    // Ochilganda: jamoa natijasi, formula va shu kuni yuvilgan gilamlar.
    expect(web).toContain('<IncentiveRowPanel');
    expect(src('components', 'payroll', 'IncentiveRowPanel.tsx')).toContain(
      "t('payroll.statement.incentive.formula'",
    );
    expect(mobile('src', 'features', 'payroll', 'AccountStatementList.tsx')).toContain(
      "t('payroll.statement.rows.incentive')",
    );
    // Buyurtma ishi formulasida rag'bat qaytib kelmasin.
    expect(src('components', 'payroll', 'work-detail-format.ts')).not.toContain('bonusRate');
    expect(src('components', 'payroll', 'WorkOrderCards.tsx')).not.toContain('bonusLine');
  });

  it('o‘z sahifasi (Moliya → Rag‘batlar), Sozlamalarda EMAS; «Bugundan» matni', () => {
    // Rag'bat — boshqaruv ishi (jonli holat, natijalar, bekor qilish),
    // sozlama emas: tor Sozlamalar ustunida 4 ta qoida 5 800 px bo'lardi.
    expect(src('pages', 'SettingsPage.tsx')).not.toContain('incentives');
    expect(src('lib', 'role-access.ts')).toContain("to: '/incentives'");
    expect(src('App.tsx')).toContain('path="incentives/:id"');
    // Eski havola yangi sahifaga olib boradi.
    // Eski sozlama tabi yo'naltiriladi (`SETTINGS_TAB_REDIRECTS`).
    expect(src('App.tsx')).toContain("incentives: '/incentives'");
    // Har amal OQIBATI bilan (bosishdan oldin) — bitta «Amallar» kartasida,
    // har kartada takrorlanadigan eski blok emas.
    const detail = src('components', 'incentives', 'IncentiveRuleDetail.tsx');
    expect(detail).toContain("incentives.actionsCard.archive");
    expect(detail).not.toContain('incentives.help');
    // Holat belgisi sarlavha YONIDA, tavsif ostida yolg'iz emas.
    expect(detail).toContain('badges=');
    expect(src('components', 'incentives', 'IncentiveRuleDialog.tsx')).toContain(
      'incentiveEffectiveCopy(',
    );
    expect(src('components', 'incentives', 'IncentiveToggleDialog.tsx')).toContain(
      'incentiveEffectiveCopy(',
    );
  });
});

describe('progressMarkers', () => {
  it('keyingi pog\'onaga qadar yetilgan chegarani chiziqda belgilaydi', () => {
    const p = {
      tiers: [
        { threshold: 400, reward: 200 },
        { threshold: 600, reward: 400 },
      ],
      teamTotal: 450,
      next: { threshold: 600, reward: 400 },
      reached: { threshold: 400, reward: 200 },
    } as unknown as Parameters<typeof progressMarkers>[0];
    expect(progressMarkers(p)).toEqual([
      { threshold: 400, position: 400 / 600, hit: true },
    ]);
  });
});

describe('hafta/oy boshlanish variantlari', () => {
  it('bugun davr boshi bo‘lsa «shu davrdan» ham bor, aks holda faqat keyingilari', async () => {
    const { periodStartOptions } = await import('./progress');
    // Chorshanba: joriy hafta tanlanmaydi — hafta bo'linmaydi.
    expect(periodStartOptions('week', '2026-09-30', 3)).toEqual({
      current: null,
      upcoming: ['2026-10-05', '2026-10-12', '2026-10-19'],
    });
    // Dushanba: shu hafta ham tanlanadi.
    expect(periodStartOptions('week', '2026-09-28', 1).current).toBe('2026-09-28');
    expect(periodStartOptions('month', '2026-09-15', 2)).toEqual({
      current: null,
      upcoming: ['2026-10-01', '2026-11-01'],
    });
  });

  it('haftalik/oylik qoida kunlik «Bugundan / Ertadan» tanlovini ishlatmaydi', () => {
    const src = (...p: string[]) =>
      require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', ...p), 'utf8') as string;
    expect(src('components', 'incentives', 'IncentiveRuleDialog.tsx')).toContain('<IncentivePeriodStartPicker');
    expect(src('components', 'incentives', 'IncentiveToggleDialog.tsx')).toContain('<IncentivePeriodStartPicker');
  });
});

describe('arxivlash davr oxirida', () => {
  it('davri tugamagan arxivlangan qoida — «ending», tugagani — «archived»', async () => {
    const { ruleState, ruleSection } = await import('./progress');
    const rule = (archiveEndsOn: string) =>
      ({
        current: { active: true },
        upcoming: [],
        archivedAt: '2026-09-15T10:00:00Z',
        archiveEndsOn,
      }) as unknown as import('./types').IncentiveRule;
    expect(ruleState(rule('2026-09-30'), '2026-09-20')).toBe('ending');
    // Oxirgi kuni ham ishlaydi.
    expect(ruleState(rule('2026-09-30'), '2026-09-30')).toBe('ending');
    expect(ruleState(rule('2026-09-30'), '2026-10-01')).toBe('archived');
    // Tugaguncha «Faol» bo'limida — xodim progressini ko'rishda davom etadi.
    expect(ruleSection(rule('2099-12-31'))).toBe('active');
  });
});

describe('pog‘ona yo‘lagi — yordamchilar', () => {
  it('tierLadder: o‘sish tartibida, har bo‘lak oldingi chegaradan boshlanadi', () => {
    const rows = tierLadder(
      [
        { threshold: 12, reward: 100000 },
        { threshold: 8, reward: 50000 },
      ],
      9,
    );
    expect(rows.map((r) => [r.from, r.threshold, r.reached])).toEqual([
      [0, 8, true],
      [8, 12, false],
    ]);
    // Belgisiz (kuzatuvchi) — hech biri yetilmagan.
    expect(tierLadder([{ threshold: 8, reward: 1 }]).every((r) => !r.reached)).toBe(true);
  });

  it('compactAmount: tor yo‘lak uchun «ming» / «mln»', () => {
    expect(compactAmount(1_500_000)).toEqual({ value: '1,5', unit: 'million' });
    expect(compactAmount(300_000)).toEqual({ value: '300', unit: 'thousand' });
    expect(compactAmount(200)).toEqual({ value: '200', unit: null });
  });

  it('nextTierSelfAmount: jamoa «har m²» — o‘z hajmi × keyingi narx, faqat «kamida» bajarilganda', () => {
    const next = { threshold: 600, reward: 400 };
    expect(nextTierSelfAmount(progress({ self: 25, minMeasure: 20, next }))).toBe(10000);
    expect(nextTierSelfAmount(progress({ self: 10, minMeasure: 20, next }))).toBeNull();
    expect(nextTierSelfAmount(progress({ self: 25, next, rewardKind: 'fixed' }))).toBeNull();
    expect(nextTierSelfAmount(progress({ self: 25, next, scope: 'individual' }))).toBeNull();
  });

  it('incentivePeriodLabel: hafta va oy qisqa nom bilan', () => {
    const month = (y: number, m: number) => `${['Sentabr', 'Oktabr'][m - 8]} ${y}`;
    expect(incentivePeriodLabel('2026-09-01', 'month', month)).toBe('Sentabr 2026');
    expect(incentivePeriodLabel('2026-09-28', 'week', month)).toBe('28 sentabr – 4 oktabr 2026');
  });

  it('karta izohsiz: eski izoh va o‘tgan davr qatori qaytib kelmasin', () => {
    const web = readFileSync(
      join(__dirname, '../../components/incentives/IncentiveProgressCard.tsx'),
      'utf8',
    );
    expect(web).toContain('<IncentiveMilestoneTrack');
    expect(web).not.toContain('fixedHighestOnly');
    expect(web).not.toContain('<LastResult');
  });
});
