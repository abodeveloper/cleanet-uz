import { readFileSync } from 'fs';
import { resolve } from 'path';
import { UserRole } from '../../../common/enums';
import { pagesForRole } from '../tools/assistant-nav-links';
import { toolsForRole } from '../tools/assistant-tool.definitions';
import {
  FINDING_DRILLDOWN,
  HEALTH_AREAS_BY_ROLE,
  drillDownsFor,
  formatHealthReport,
  judgeCashShortage,
  judgeDebt,
  judgeLateCompletion,
  judgeOverdueOpen,
  judgePendingMoney,
  judgeStaffCash,
  judgeLowRatings,
  sinceText,
  judgeRewash,
  judgeSalesTrend,
  judgeStuckStages,
  sortFindings,
} from './business-health-rules';

/**
 * Biznes salomatligi — hukm chegaralari. Muammoni model emas, shu qoidalar
 * topadi, shuning uchun «muammo bor/yo‘q» qarori testda qotiriladi.
 */
describe('biznes salomatligi qoidalari', () => {
  it('sarlavha dalil bilan zid emas: haqiqiy muddat, nomlangan summa', () => {
    const one = judgePendingMoney('waivers', {
      count: 1,
      amount: 8000,
      oldestHours: 7 * 24 + 21,
    })!;
    expect(one.title).toBe('Kechish so‘rovi 7 kundan beri javobsiz');
    expect(one.facts).toEqual(["Kechish so‘ralgan summa: 8 000 so'm"]);
    const many = judgePendingMoney('expenses', {
      count: 3,
      amount: 90000,
      oldestHours: 30,
    })!;
    expect(many.title).toBe(
      '3 ta chiqim tasdiq kutmoqda — eng uzog‘i 1 kundan beri',
    );
  });

  it('nol aytilmaydi va oldingi davr «undan oldingi» deb nomlanadi', () => {
    const f = judgeLowRatings({ low: 0, rated: 4, complaints: 2, prevLow: 1 })!;
    expect(f.title).toBe('Oxirgi 30 kunda 2 ta shikoyat');
    expect(f.facts.join(' ')).not.toMatch(/o‘tgan 30 kun/);
    expect(f.facts).toContain('Undan oldingi 30 kunda past baho: 1 ta');
  });

  it('dalildagi muddat oddiy so‘z bilan — «11 kundan beri», soat aniqligi yo‘q', () => {
    expect(sinceText(5.4)).toBe('5 soatdan beri');
    expect(sinceText(11 * 24 + 16)).toBe('11 kundan beri');
    const f = judgeStaffCash({
      count: 1,
      amount: 20000,
      byPerson: [{ name: 'Kamron Komilov', amount: 20000, oldestHours: 280 }],
    } as never)!;
    expect(f.facts[0]).toBe(
      "Kamron Komilov — 20 000 so'm, 11 kundan beri topshirilmagan",
    );
  });

  it('hammasi joyida bo‘lsa topilma yo‘q (soxta muammo o‘ylab topilmaydi)', () => {
    expect(judgeStuckStages([])).toBeNull();
    expect(
      judgeOverdueOpen({ overdue: 0, openWithPromise: 20, oldestHours: 0 }),
    ).toBeNull();
    expect(
      judgeLateCompletion({
        late: 1,
        completed: 40,
        prevLate: 1,
        prevCompleted: 40,
      }),
    ).toBeNull();
    expect(judgeSalesTrend({ orders: 95, prevOrders: 100 })).toBeNull();
    expect(judgeCashShortage({ days: 0, amount: 0, byPerson: [] })).toBeNull();
  });

  it('kichik namunada foiz hukm qilinmaydi (3 tadan 1 tasi — 33% emas)', () => {
    expect(
      judgeLateCompletion({
        late: 2,
        completed: 3,
        prevLate: 0,
        prevCompleted: 0,
      }),
    ).toBeNull();
    expect(
      judgeRewash({
        washed: 4,
        rewash: 2,
        prevWashed: 0,
        prevRewash: 0,
        workers: [],
      }),
    ).toBeNull();
    expect(judgeSalesTrend({ orders: 1, prevOrders: 5 })).toBeNull();
  });

  it('yomonlashish o‘zi muammo — chegaradan past bo‘lsa ham', () => {
    // 4% dan 9% ga: chegara (15%) dan past, lekin 5 punktdan ko‘p o‘sgan.
    const f = judgeLateCompletion({
      late: 9,
      completed: 100,
      prevLate: 4,
      prevCompleted: 100,
    });
    expect(f).not.toBeNull();
    expect(f!.facts.join(' ')).toContain('4% edi');
  });

  it('qayta yuvishda ajralib turgan xodim nomlanadi', () => {
    const f = judgeRewash({
      washed: 100,
      rewash: 4,
      prevWashed: 100,
      prevRewash: 4,
      workers: [
        { name: 'Bekzod', washed: 10, rewash: 3 },
        { name: 'Sardor', washed: 90, rewash: 1 },
      ],
    });
    expect(f).not.toBeNull();
    expect(f!.title).toContain('Bekzod');
    expect(f!.title).not.toContain('Sardor');
  });

  it('kassa kamomadi bir odamda takrorlansa — jiddiy', () => {
    const f = judgeCashShortage({
      days: 2,
      amount: 70000,
      byPerson: [{ name: 'Kassir', days: 2, amount: 70000 }],
    });
    expect(f!.severity).toBe('critical');
    expect(f!.title).toContain('70 000');
  });

  it('bitta kechikkan buyurtma «100%» deb jiddiy sanalmaydi', () => {
    const f = judgeOverdueOpen({
      overdue: 1,
      openWithPromise: 1,
      oldestHours: 30,
    })!;
    expect(f.severity).toBe('warning');
    expect(f.facts.join(' ')).not.toContain('100%');
  });

  it('eski qarz ulushi bo‘yicha jiddiylik', () => {
    expect(judgeDebt({ total: 1000, overdue: 0, debtors: 2 })).toBeNull();
    expect(judgeDebt({ total: 1000, overdue: 600, debtors: 2 })!.severity).toBe(
      'critical',
    );
  });

  it('tiqilish — eng ko‘p bosqich sarlavhada', () => {
    const f = judgeStuckStages([
      { stage: 'wash_queue', count: 1, oldestHours: 30 },
      { stage: 'pack_queue', count: 4, oldestHours: 50 },
    ]);
    expect(f!.title).toContain('ko‘pi «Qadoqlash navbati» bosqichida');
    expect(f!.facts[1]).toBe(
      '«Yuvish navbati» bosqichida 1 ta buyum, eng uzog‘i 1 kundan beri',
    );
    expect(f!.severity).toBe('critical');
    // Bir necha soatlik kechikish — ogohlantirish, hali jiddiy emas.
    expect(
      judgeStuckStages([{ stage: 'washing', count: 6, oldestHours: 4 }])!
        .severity,
    ).toBe('warning');
  });

  it('foiz o‘zbekcha — o‘nlik vergul bilan', () => {
    const f = judgeOverdueOpen({
      overdue: 4,
      openWithPromise: 12,
      oldestHours: 50,
    })!;
    expect(f.facts[0]).toContain('(33,3%)');
  });

  it('menejer pul sohasini ko‘rmaydi', () => {
    expect(HEALTH_AREAS_BY_ROLE[UserRole.COMPANY_ADMIN]).toContain('money');
    expect(HEALTH_AREAS_BY_ROLE[UserRole.MANAGER]).not.toContain('money');
    expect(HEALTH_AREAS_BY_ROLE[UserRole.CASHIER]).toBeUndefined();
  });

  it('jiddiy topilmalar birinchi', () => {
    const info = judgePendingMoney('waivers', {
      count: 1,
      amount: 10,
      oldestHours: 30,
    })!;
    const critical = judgeCashShortage({
      days: 3,
      amount: 1,
      byPerson: [{ name: 'A', days: 3, amount: 1 }],
    })!;
    expect(sortFindings([info, critical])[0].id).toBe('cash_shortage');
  });

  it('hisobotda muammosiz sohalar ham aytiladi, menyuda yo‘q sahifa aytilmaydi', () => {
    const f = judgeOverdueOpen({
      overdue: 3,
      openWithPromise: 10,
      oldestHours: 5,
    })!;
    const text = formatHealthReport(
      [f],
      ['workshop', 'quality'],
      () => undefined,
    );
    expect(text).toContain('Muammo topilmagan sohalar: Sifat');
    expect(text).not.toContain('Sahifa:');
  });

  it('chuqurlashtirish tool‘lari haqiqiy va rahbarga ruxsatli', () => {
    const admin = new Set<string>(
      toolsForRole(UserRole.COMPANY_ADMIN).map((t) => t.name),
    );
    const all = Object.values(FINDING_DRILLDOWN).flat();
    expect(all.filter((n) => !admin.has(n))).toEqual([]);
  });

  it('chuqurlashtirish jiddiylik tartibida, takrorsiz', () => {
    const overdue = judgeOverdueOpen({
      overdue: 20,
      openWithPromise: 30,
      oldestHours: 5,
    })!;
    const late = judgeLateCompletion({
      late: 20,
      completed: 100,
      prevLate: 20,
      prevCompleted: 100,
    })!;
    const cash = judgeCashShortage({
      days: 1,
      amount: 5,
      byPerson: [{ name: 'A', days: 1, amount: 5 }],
    })!;
    expect(drillDownsFor([cash, late, overdue])).toEqual([
      'problem_orders',
      'cash_close_history',
      'staff_performance',
    ]);
  });

  it('har topilma havolasi rahbar MENYUSIDAGI sahifa', () => {
    const menu = new Set(
      pagesForRole(UserRole.COMPANY_ADMIN).map((p) => p.href),
    );
    const source = readFileSync(
      resolve(__dirname, 'business-health-rules.ts'),
      'utf8',
    );
    const hrefs = [...source.matchAll(/'(\/[a-z0-9/-]+)'/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(10);
    expect(hrefs.filter((h) => !menu.has(h))).toEqual([]);
  });
});

describe('korxona sozlagan chegaralar', () => {
  const rewash = {
    washed: 100,
    rewash: 4,
    prevWashed: 100,
    prevRewash: 4,
    workers: [],
  };

  it('chegara pasaytirilsa — avval jim ko‘rsatkich topilma bo‘ladi', () => {
    expect(judgeRewash(rewash)).toBeNull();
    expect(judgeRewash(rewash, { warn: 3, crit: 8 })?.severity).toBe('warning');
  });

  it('chegara ko‘tarilsa — topilma jimiydi, jiddiylik ham shundan', () => {
    const sales = { orders: 70, prevOrders: 100 };
    expect(judgeSalesTrend(sales)?.severity).toBe('critical');
    expect(judgeSalesTrend(sales, { warn: 20, crit: 40 })?.severity).toBe(
      'warning',
    );
    expect(judgeSalesTrend(sales, { warn: 35, crit: 50 })).toBeNull();
  });
});
