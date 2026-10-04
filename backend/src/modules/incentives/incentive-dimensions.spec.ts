import {
  evaluateIncentive,
  incentivePeriodRange,
  nextPeriodStart,
  snapPeriodStart,
  tierOrderIssue,
  archiveEndDay,
} from './incentive-math';

const tiers = [
  { threshold: 400, reward: 200 },
  { threshold: 600, reward: 400 },
];
const c = (workerId: string, measure: number, eligible = true) => ({
  workerId,
  measure,
  eligible,
});

describe('rag‘bat — to‘rt tur (jamoa/shaxsiy × birlik/qat’iy)', () => {
  it('jamoa + birlik: jamoa pog‘onasi narxi × o‘z hajmi (avvalgi xatti-harakat)', () => {
    const r = evaluateIncentive({
      scope: 'team',
      rewardKind: 'per_unit',
      contributions: [c('a', 300), c('b', 200), c('x', 10)],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    expect(r.teamTotal).toBe(510);
    const a = r.awards.find((w) => w.workerId === 'a')!;
    expect(a.amount).toBe(300 * 200);
    expect(r.awards.find((w) => w.workerId === 'x')!.qualified).toBe(false);
  });

  it('jamoa + qat’iy: eng yuqori pog‘ona summasi hissaga qarab bo‘linadi', () => {
    const fixed = [
      { threshold: 400, reward: 50_000 },
      { threshold: 600, reward: 120_000 },
    ];
    const r = evaluateIncentive({
      scope: 'team',
      rewardKind: 'fixed',
      contributions: [c('a', 400), c('b', 200), c('x', 10)],
      tiers: fixed,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    // 610 → 600 pog'onasi: 120 000 (50 000 + 120 000 EMAS).
    expect(r.tier?.threshold).toBe(600);
    expect(r.pool).toBe(120_000);
    expect(r.awards.find((w) => w.workerId === 'a')!.amount).toBe(80_000);
    expect(r.awards.find((w) => w.workerId === 'b')!.amount).toBe(40_000);
    expect(r.awards.find((w) => w.workerId === 'x')!.amount).toBe(0);
  });

  it('jamoa + qat’iy: rejaga yetilmasa hech kimga yo‘q', () => {
    const r = evaluateIncentive({
      scope: 'team',
      rewardKind: 'fixed',
      contributions: [c('a', 100)],
      tiers: [{ threshold: 400, reward: 50_000 }],
      minMeasure: 0,
      rewardMode: 'flat',
    });
    expect(r.pool).toBe(0);
  });

  it('shaxsiy + birlik: har kim O‘Z hajmi bilan, jamoaga qaramaydi', () => {
    const r = evaluateIncentive({
      scope: 'individual',
      rewardKind: 'per_unit',
      contributions: [c('a', 450), c('b', 100)],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    expect(r.awards.find((w) => w.workerId === 'a')!.amount).toBe(450 * 200);
    expect(r.awards.find((w) => w.workerId === 'b')!.qualified).toBe(false);
  });

  it('shaxsiy + qat’iy: faqat eng yuqori yetilgan pog‘ona (Quest)', () => {
    const r = evaluateIncentive({
      scope: 'individual',
      rewardKind: 'fixed',
      contributions: [c('a', 650), c('b', 450), c('d', 100)],
      tiers: [
        { threshold: 400, reward: 50_000 },
        { threshold: 600, reward: 120_000 },
      ],
      minMeasure: 0,
      rewardMode: 'flat',
    });
    expect(r.awards.find((w) => w.workerId === 'a')!.amount).toBe(120_000);
    expect(r.awards.find((w) => w.workerId === 'b')!.amount).toBe(50_000);
    expect(r.awards.find((w) => w.workerId === 'd')!.amount).toBe(0);
  });

  it('rag‘bat olmaydigan rol jami hajmga kiradi, lekin pul olmaydi', () => {
    const r = evaluateIncentive({
      scope: 'individual',
      rewardKind: 'fixed',
      contributions: [c('m', 700, false)],
      tiers: [{ threshold: 400, reward: 50_000 }],
      minMeasure: 0,
      rewardMode: 'flat',
    });
    expect(r.awards).toHaveLength(0);
  });
});

describe('rag‘bat davri — bir butun', () => {
  it('hafta — dushanba..yakshanba', () => {
    // 2026-09-27 — yakshanba.
    expect(incentivePeriodRange('2026-09-27', 'week')).toEqual({
      from: '2026-09-21',
      to: '2026-09-27',
    });
    expect(incentivePeriodRange('2026-09-28', 'week').from).toBe('2026-09-28');
  });

  it('oy — kalendar oyi (fevral ham)', () => {
    expect(incentivePeriodRange('2026-02-14', 'month')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(nextPeriodStart('2026-12-01', 'month')).toBe('2027-01-01');
  });

  it('boshlanish kuni keyingi davr boshiga suriladi (davr o‘rtasidan emas)', () => {
    expect(snapPeriodStart('2026-09-24', 'week')).toBe('2026-09-28');
    expect(snapPeriodStart('2026-09-28', 'week')).toBe('2026-09-28');
    expect(snapPeriodStart('2026-09-24', 'month')).toBe('2026-10-01');
    expect(snapPeriodStart('2026-10-01', 'month')).toBe('2026-10-01');
    expect(snapPeriodStart('2026-09-24', 'day')).toBe('2026-09-24');
  });
});

describe('pog‘onalar — yuqorisi kamroq bermasin', () => {
  it('mukofot chegara bilan birga o‘sishi shart', () => {
    // 300 m² da 30 000 — 200 m² dagi 50 000 dan kam: ko'proq ishlagan kam oladi.
    expect(
      tierOrderIssue([
        { threshold: 200, reward: 50000 },
        { threshold: 300, reward: 30000 },
      ]),
    ).toBe(1);
    expect(
      tierOrderIssue([
        { threshold: 300, reward: 80000 },
        { threshold: 200, reward: 50000 },
      ]),
    ).toBeNull();
    expect(tierOrderIssue([{ threshold: 200, reward: 50000 }])).toBeNull();
  });
});

describe('hafta/oy bo‘linmaydi — o‘zgarish KEYINGI davrdan', () => {
  it('oy o‘rtasidagi sana keyingi oy boshiga suriladi (orqaga emas)', () => {
    // 15-sentabrda «ertadan to'xtatish» — sentabr to'liq hisoblanadi.
    expect(snapPeriodStart('2026-09-16', 'month')).toBe('2026-10-01');
    expect(snapPeriodStart('2026-10-01', 'month')).toBe('2026-10-01');
    expect(snapPeriodStart('2026-09-30', 'week')).toBe('2026-10-05');
    expect(snapPeriodStart('2026-09-28', 'week')).toBe('2026-09-28');
  });

  it('kuchga kirmagan rejani qaytaruvchi qaror uni bekor qiladi', () => {
    // Oy o'rtasida to'xtatilib, o'sha oyda qayta yoqilsa — «1-oktabrdan
    // faol» degan bo'sh o'zgarish qolmasin: reja bekor qilinadi.
    const src = require('node:fs').readFileSync(
      require('node:path').join(__dirname, 'incentives.service.ts'),
      'utf8',
    ) as string;
    expect(src).toContain('private async undoIfRevert(');
    const calls = src.match(/await this\.undoIfRevert\(/g) ?? [];
    expect(calls.length).toBe(2); // toggle + updateRule
  });
});

describe('arxivlash — davr oxirida (davr kesilmaydi)', () => {
  it('kunlik — arxivlangan kun, hafta/oy — o‘sha davr oxirigacha ishlaydi', () => {
    expect(archiveEndDay('2026-09-15', 'day')).toBe('2026-09-15');
    // Chorshanba arxivlansa, hafta yakshanbagacha to'liq hisoblanadi.
    expect(archiveEndDay('2026-09-30', 'week')).toBe('2026-10-04');
    // 15-sentabrda arxivlansa — sentabr oxirigacha, to'liq oylik reja bilan.
    expect(archiveEndDay('2026-09-15', 'month')).toBe('2026-09-30');
  });

  it('servis davrni kesmaydi va arxivdan chiqarish faqat oldinga', () => {
    const src = require('node:fs').readFileSync(
      require('node:path').join(__dirname, 'incentives.service.ts'),
      'utf8',
    ) as string;
    // Eski «kesilgan oxirgi davr» shoxi qaytib kelmasin.
    expect(src).not.toContain('kesilgan oxirgi davr');
    expect(src).toContain('if (range.to > lastDay) break;');
    // Qayta ishga tushirish sanasi davr boshiga OLDINGA suriladi.
    expect(src).toMatch(/const start = snapPeriodStart\(this\.resolveDay\(effectiveFrom\)/);
  });
});
