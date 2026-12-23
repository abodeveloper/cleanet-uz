import { readFileSync } from 'fs';
import { join } from 'path';
import {
  effectiveRate,
  teamPool,
  evaluateTeamDay,
  isVersionReduction,
  nextTier,
  reachedTier,
  versionForDay,
  splitWhole,
} from './incentive-math';

/**
 * Rag'bat — «jamoa bir kunda 400 m² yuvsa, har m² uchun +200», shaxsiy
 * minimum esa QAT'IY m² (default 30), hamma pog'onaga bitta.
 */
const tiers = [{ threshold: 400, reward: 200 }];
const c = (workerId: string, measure: number, eligible = true) => ({
  workerId,
  measure,
  eligible,
});

describe('rag‘bat — kunlik jamoa hisobi (qat‘iy minimum)', () => {
  it('350 + 50, minimum 30: ikkalasi ham oladi — har kim o‘z m² i uchun', () => {
    const r = evaluateTeamDay({
      contributions: [c('a', 350), c('b', 50)],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    expect(r.teamTotal).toBe(400);
    expect(r.minimum).toBe(30);
    expect(r.awards.find((x) => x.workerId === 'a')?.amount).toBe(70_000);
    expect(r.awards.find((x) => x.workerId === 'b')?.amount).toBe(10_000);
  });

  it('minimumdan kam yuvgan oddiy tarifda qoladi; minimum xodimlar soniga bog‘liq emas', () => {
    const two = evaluateTeamDay({
      contributions: [c('a', 380), c('b', 20)],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    const five = evaluateTeamDay({
      contributions: [
        c('a', 100),
        c('b', 100),
        c('d', 100),
        c('e', 80),
        c('f', 20),
      ],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    expect(two.awards.find((x) => x.workerId === 'b')?.qualified).toBe(false);
    expect(five.minimum).toBe(two.minimum);
    expect(five.awards.find((x) => x.workerId === 'f')?.qualified).toBe(false);
  });

  it('0 = yuvgan har kim oladi', () => {
    const r = evaluateTeamDay({
      contributions: [c('a', 395), c('b', 5)],
      tiers,
      minMeasure: 0,
      rewardMode: 'flat',
    });
    expect(r.awards.every((x) => x.qualified)).toBe(true);
  });

  it('reja bajarilmasa — hech kim olmaydi', () => {
    const r = evaluateTeamDay({
      contributions: [c('a', 200), c('b', 199)],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    expect(r.tier).toBeNull();
    expect(r.awards.every((x) => !x.qualified)).toBe(true);
  });

  it('minimumdan o‘tgan har kim jamoa yetgan ENG YUQORI pog‘onani oladi', () => {
    const two = [...tiers, { threshold: 600, reward: 400 }];
    expect(reachedTier(650, two)).toEqual({ threshold: 600, reward: 400 });
    expect(nextTier(450, two)).toEqual({ threshold: 600, reward: 400 });
    const r = evaluateTeamDay({
      contributions: [c('a', 400), c('x', 70), c('b', 180)],
      tiers: two,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    // 70 m² yuvgan xodim ham 600 narxini oladi — pog‘onaga bog‘liq minimum yo‘q.
    expect(r.awards.find((x) => x.workerId === 'x')).toMatchObject({
      tier: { threshold: 600, reward: 400 },
      amount: 28_000,
    });
    expect(r.steps.map((st) => st.minimum)).toEqual([30, 30]);
    expect(r.pool).toBe(r.awards.reduce((sum, a) => sum + a.amount, 0));
  });

  it('boshqa rol (menejer) jamiga kiradi, rag‘bat olmaydi', () => {
    const r = evaluateTeamDay({
      contributions: [c('a', 300), c('m', 100, false)],
      tiers,
      minMeasure: 30,
      rewardMode: 'flat',
    });
    expect(r.teamTotal).toBe(400);
    expect(r.awards.map((x) => x.workerId)).toEqual(['a']);
  });

  it('pog‘ona-pog‘ona: narx keyingi chegarada to‘xtatiladi (stepRate)', () => {
    const two = [...tiers, { threshold: 600, reward: 400 }];
    const r = evaluateTeamDay({
      contributions: [c('a', 400), c('b', 300)],
      tiers: two,
      minMeasure: 30,
      rewardMode: 'bracket',
    });
    expect(r.awards[0]?.rate).toBe(effectiveRate(700, two, 'bracket'));
  });
});

describe('rag‘bat — hisoblash usuli (500 m², 400 → +200, 600 → +400)', () => {
  const two = [
    { threshold: 400, reward: 200 },
    { threshold: 600, reward: 400 },
  ];

  it('pog‘ona-pog‘ona: 0–400 × 200 + 400–500 × 400 = 120 000 → 240/m²', () => {
    expect(teamPool(500, two, 'bracket')).toBe(120_000);
    expect(effectiveRate(500, two, 'bracket')).toBe(240);
    const r = evaluateTeamDay({
      contributions: [c('umid', 150), c('a', 200), c('b', 150)],
      tiers: two,
      minMeasure: 30,
      rewardMode: 'bracket',
    });
    expect(r.awards.find((x) => x.workerId === 'umid')?.amount).toBe(36_000);
    // Xodimlar summasi = jamoa puli (hammasi minimumga yetgan).
    expect(r.awards.reduce((sum, x) => sum + x.amount, 0)).toBe(r.pool);
  });

  it('butun kun bitta narxda: 500 × 200', () => {
    expect(teamPool(500, two, 'flat')).toBe(100_000);
    expect(effectiveRate(700, two, 'flat')).toBe(400);
  });

  it('faqat oshgan qismi: 400–500 × 200 = 20 000; 700 da + 600–700 × 400', () => {
    expect(teamPool(500, two, 'excess')).toBe(20_000);
    expect(teamPool(700, two, 'excess')).toBe(200 * 200 + 100 * 400);
  });

  it('birinchi chegaraga yetilmasa — hech bir usulda pul yo‘q', () => {
    for (const mode of ['bracket', 'flat', 'excess'] as const) {
      expect(teamPool(399, two, mode)).toBe(0);
    }
  });

  it('bitta pog‘onada pog‘ona-pog‘ona = butun kun', () => {
    expect(teamPool(450, tiers, 'bracket')).toBe(teamPool(450, tiers, 'flat'));
  });
});

describe('rag‘bat — versiyalar va pasaytirish', () => {
  const v = (
    id: string,
    effectiveFrom: string,
    active = true,
    reward = 200,
  ) => ({
    id,
    effectiveFrom,
    active,
    tiers: [{ threshold: 400, reward }],
    minMeasure: 30,
    cancelledAt: null,
  });

  it('har kun o‘sha kuni amaldagi versiya bilan', () => {
    const list = [v('a', '2026-09-01'), v('b', '2026-10-01', true, 300)];
    expect(versionForDay(list, '2026-09-30')?.id).toBe('a');
    expect(versionForDay(list, '2026-10-01')?.id).toBe('b');
    expect(versionForDay(list, '2026-08-31')).toBeNull();
  });

  it('bekor qilingan versiya hisobga olinmaydi', () => {
    const list = [
      v('a', '2026-09-01'),
      { ...v('b', '2026-10-01'), cancelledAt: new Date() },
    ];
    expect(versionForDay(list, '2026-10-05')?.id).toBe('a');
  });

  it('pasaytirish: to‘xtatish, summa kamayishi, chegara oshishi, minimum oshishi', () => {
    const base = v('a', '2026-09-01');
    expect(isVersionReduction(base, { ...base, active: false })).toBe(true);
    expect(
      isVersionReduction(base, {
        ...base,
        tiers: [{ threshold: 400, reward: 150 }],
      }),
    ).toBe(true);
    expect(
      isVersionReduction(base, {
        ...base,
        tiers: [{ threshold: 450, reward: 200 }],
      }),
    ).toBe(true);
    expect(isVersionReduction(base, { ...base, minMeasure: 40 })).toBe(true);
    expect(isVersionReduction(base, { ...base, rewardMode: 'bracket' })).toBe(
      true,
    );
    // Oshirish va qayta yoqish — pasaytirish emas.
    expect(
      isVersionReduction(base, {
        ...base,
        tiers: [{ threshold: 350, reward: 250 }],
      }),
    ).toBe(false);
    expect(isVersionReduction({ ...base, active: false }, base)).toBe(false);
  });
});

describe('rag‘bat — manba guardlari', () => {
  const read = (p: string) => readFileSync(join(__dirname, p), 'utf8');
  const svc = read('incentives.service.ts');
  const payroll = read('../payroll/payroll.service.ts');
  const migration = read('../../migrations/1792160000000-IncentiveRules.ts');

  it('hajm = ish haqi to‘lanadigan yuvish: qayta yuvish HAM, qaytarilgani emas', () => {
    const contributions = svc.slice(
      svc.indexOf('private async contributions('),
      svc.indexOf('.getRawMany', svc.indexOf('private async contributions(')),
    );
    // Ish haqi bilan bir qoida: `counted` = tan olingan ish.
    expect(contributions).toContain('WorkLogStatus.COUNTED');
    expect(contributions).toContain('ServiceUnitType.SQ_METER');
    // «Faqat birinchi yuvish» sharti qaytib kelmasin — o'sha kuni qayta
    // yuvishga tushgan gilamni yuvish ham jamoaning ishi.
    expect(contributions).not.toMatch(/NOT EXISTS/);
  });

  it('davr bir marta hisoblanadi (noyob indeks + mavjudlik tekshiruvi)', () => {
    expect(migration).toMatch(
      /UNIQUE INDEX[\s\S]*incentive_days[\s\S]*"rule_id", "day_key"/,
    );
    expect(svc).toMatch(
      /findOne\(IncentiveDay, \{\s*where: \{ companyId, ruleId: rule\.id, dayKey: from \}/,
    );
  });

  it('pul — o‘z KUNIGA mukofot (buyurtma yopilishini kutmaydi)', () => {
    // Rag'bat jamoaning kunlik natijasi: boshqa mukofotlar kabi
    // payroll_adjustments ga, kun oxiri sanasi bilan, rag'batga bog'lanib.
    expect(svc).toMatch(/type: PayrollAdjustmentType\.BONUS/);
    expect(svc).toContain('incentiveAwardId: input.awardId');
    expect(svc).toContain('const recordedAt = new Date(end.getTime() - 1000);');
    // Scheduler'da tenant konteksti yo'q — defterga korxona aniq uzatiladi.
    expect(svc).toContain(
      'const opts = { companyId: input.companyId, createdById: null };',
    );
    // Ish yozuviga rag'bat endi YOZILMAYDI (ilgari «kutilmoqda» ga tushardi).
    expect(svc).not.toMatch(/bonusUnitRate:\s*a\.rate/);
    expect(payroll).not.toMatch(/bonusOnly/);
    expect(payroll).not.toMatch(/earned: main\.earned \+ bonus/);
  });

  it('bekor qilish — mukofot yozuvi bekor qilinadi, ikki tomonlama', () => {
    // Rag'bat sahifasidan: mukofot ham bekor (o'chmaydi, cancelled_at).
    expect(svc).toMatch(/where: \{ companyId, incentiveAwardId: input\.id \}/);
    expect(svc).toContain('adj.cancelledAt = cancelledAt;');
    // Hisobdan «Bekor qilish»: rag'bat ham bekor.
    expect(payroll).toMatch(
      /if \(adj\.incentiveAwardId\) \{[\s\S]*?IncentiveAwardStatus\.CANCELLED/,
    );
  });

  it('o‘chirish/arxivlashdan oldin tugagan kunlar hisoblanadi — bonus yo‘qolmaydi', () => {
    expect(svc).toMatch(
      /async deleteRule[\s\S]*?await this\.evaluateRule\([\s\S]*?dayRepo\.count/,
    );
    expect(svc).toMatch(
      /async archiveRule[\s\S]*?if \(archived\) \{\s*await this\.evaluateRule\(/,
    );
  });

  it('arxivlangan kuni ham hisoblanadi (ertadan to‘xtaydi)', () => {
    expect(svc).toMatch(/businessDateKey\(new Date\(rule\.archivedAt\)\)/);
  });

  it('raw so‘rovda sana SQL da matnga aylantiriladi (pg `date` → JS Date)', () => {
    // String(Date) «Thu Sep 24» beradi va kunlar tsikli ikkinchi kundan
    // to'xtab qolardi.
    expect(svc).not.toMatch(/select\('MAX\(d\.day_key\)'/);
    expect(svc).not.toMatch(/addSelect\('MAX\(d\.day_key\)'/);
    expect(svc).not.toMatch(/addSelect\('a\.dayKey'/);
  });

  it('bugundan pasaytirish — faqat bugungi tuzatish', () => {
    expect(svc).toContain('isVersionReduction(');
    expect(svc).toMatch(/reduces && !correction/);
  });
});

describe('jamoa mukofoti butun so‘mda bo‘linadi', () => {
  it.each([
    [100_000, [1, 1, 1], [33_334, 33_333, 33_333]],
    [100_000, [216, 156, 24], [54_545, 39_394, 6_061]],
    [100_000, [36, 24], [60_000, 40_000]],
    [0, [1, 2], [0, 0]],
  ])('%i → %j', (pot, weights, expected) => {
    const parts = splitWhole(pot, weights);
    expect(parts).toEqual(expected);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(pot);
  });

  it('har qanday ulushda yig‘indi mukofotga teng', () => {
    for (let n = 1; n < 40; n += 1) {
      const weights = Array.from({ length: n }, (_, i) => 1 + ((i * 7.31) % 13));
      expect(splitWhole(99_999, weights).reduce((a, b) => a + b, 0)).toBe(99_999);
    }
  });
});

describe('hisobdagi rag‘bat tafsiloti (`incentiveDetails`)', () => {
  it('davrning hammasi va shu o‘lchovning ishi olinadi', () => {
    const payroll = readFileSync(
      join(__dirname, '../payroll/payroll.service.ts'),
      'utf8',
    );
    const body = payroll.slice(
      payroll.indexOf('private async incentiveDetails('),
      payroll.indexOf('async getStatement('),
    );
    // Ilgari haftalik «72 m²» ostida faqat dushanbaning 12 m² i, qadoqlash
    // mukofotida esa yuvilgan gilamlar turardi (2026-12-23).
    expect(body).toContain("businessDayEdge(periodTo, 'end')");
    expect(body).toContain('{ role: spec.workLogRole }');
    expect(body).not.toContain('WorkLogRole.WASHER');
  });
});
