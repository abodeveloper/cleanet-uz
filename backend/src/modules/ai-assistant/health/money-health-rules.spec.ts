import { PayoutRhythm } from '../../../common/enums';
import {
  judgeExpenseGrowth,
  judgeLaborShare,
  judgeNetResult,
  judgePayrollOverdue,
  moneyWindows,
  perPeriod,
  type MoneyPeriod,
} from './money-health-rules';

const period = (o: Partial<MoneyPeriod> = {}): MoneyPeriod => ({
  revenue: 20_000_000,
  labor: 6_000_000,
  expenses: 3_000_000,
  cashShortage: 0,
  byCategory: { chemicals: 2_000_000, rent: 1_000_000 },
  ...o,
});
const label = (c: string) =>
  ({ chemicals: 'Kimyoviy vositalar', rent: 'Ijara' })[c] ?? c;

describe('pul tahlili — maosh ritmida', () => {
  it('haftalik: oxirgi 4 to‘liq maosh haftasi (dushanba–yakshanba) ↔ undan oldingi 4', () => {
    // 2026-10-27 — seshanba; oxirgi tugagan yakshanba 25-oktabr.
    const w = moneyWindows(PayoutRhythm.WEEKLY, '2026-10-27');
    expect(w.current).toMatchObject({ from: '2026-09-28', to: '2026-10-25' });
    expect(w.previous).toMatchObject({ from: '2026-08-31', to: '2026-09-27' });
    expect(w.current.label).toBe('oxirgi 4 hafta (28-sentabr – 25-oktabr)');
  });

  it('yakshanba hali tugamagan — o‘sha hafta kirmaydi', () => {
    expect(moneyWindows(PayoutRhythm.WEEKLY, '2026-10-25').current.to).toBe(
      '2026-10-18',
    );
  });

  it('kunlik to‘lov — haftalarda o‘ylanadi', () => {
    expect(moneyWindows(PayoutRhythm.DAILY, '2026-10-27').unit).toBe('week');
  });

  it('oylik: o‘tgan to‘liq oy ↔ oldingi 3 oy o‘rtachasi', () => {
    const w = moneyWindows(PayoutRhythm.MONTHLY, '2026-10-27');
    expect(w.current).toMatchObject({ from: '2026-09-01', to: '2026-09-30' });
    expect(w.previous).toMatchObject({ from: '2026-06-01', to: '2026-08-31' });
    expect(w.previousSpan).toBe(3);
    expect(perPeriod(period({ revenue: 60 }), 3).revenue).toBe(20);
  });

  it('yanvarda o‘tgan oy — dekabr', () => {
    const w = moneyWindows(PayoutRhythm.MONTHLY, '2027-01-10');
    expect(w.current).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
    expect(w.previous.from).toBe('2026-09-01');
  });
});

describe('kechikkan maosh', () => {
  it('yo‘q bo‘lsa — topilma yo‘q', () => {
    expect(judgePayrollOverdue([], '2026-10-27')).toBeNull();
  });

  it('bitta xodim — ismi sarlavhada, to‘lov kuni sana bilan', () => {
    const f = judgePayrollOverdue(
      [
        {
          name: 'Bekzod Ergashev',
          payable: 420000,
          missedDay: '2026-10-24',
          missedCount: 1,
        },
      ],
      '2026-10-27',
    )!;
    expect(f.title).toBe(
      "Bekzod Ergashevga maosh to‘lov kunida berilmagan — 420 000 so'm",
    );
    expect(f.facts).toEqual(['To‘lov kuni 24-oktabr edi — 3 kun o‘tdi']);
    expect(f.severity).toBe('warning');
  });

  it('ikki to‘lov kuni o‘tkazilgan yoki bir hafta kechikkan — jiddiy', () => {
    const f = judgePayrollOverdue(
      [{ name: 'A', payable: 1000, missedDay: '2026-10-13', missedCount: 2 }],
      '2026-10-27',
    )!;
    expect(f.severity).toBe('critical');
    expect(f.facts[0]).toBe('13-oktabrdan beri 2 ta to‘lov kunida olmagan');
  });
});

describe('kechikkan maosh — ko‘p odam', () => {
  it('4 tadan ortig‘i sanab o‘tilmaydi', () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({
      name: `X${i}`,
      payable: 100,
      missedDay: '2026-10-24',
      missedCount: 1,
    }));
    const f = judgePayrollOverdue(rows, '2026-10-27')!;
    expect(f.facts).toHaveLength(5);
    expect(f.facts[4]).toBe('… va yana 2 kishi');
  });
});

describe('ish haqi ulushi', () => {
  const w = moneyWindows(PayoutRhythm.WEEKLY, '2026-10-27');

  it('odatdagidek bo‘lsa — jim', () => {
    expect(judgeLaborShare(period(), period(), w)).toBeNull();
  });

  it('tushum tushib, ish haqi o‘sha qolsa — sababi bilan', () => {
    const f = judgeLaborShare(period({ revenue: 15_000_000 }), period(), w)!;
    expect(f.title).toBe('Ish haqi tushumning 40%iga chiqdi — odatda 30% edi');
    expect(f.severity).toBe('critical');
    expect(f.facts).toContain(
      'Sabab: tushum 25% kamaydi, ish haqi esa deyarli o‘zgarmadi',
    );
  });
});

describe('chiqim o‘sishi', () => {
  const w = moneyWindows(PayoutRhythm.WEEKLY, '2026-10-27');

  it('tushum bilan birga o‘sgan chiqim — muammo emas', () => {
    expect(
      judgeExpenseGrowth(
        period({ revenue: 30_000_000, expenses: 4_200_000 }),
        period(),
        w,
        label,
      ),
    ).toBeNull();
  });

  it('tushumdan tez o‘sgan chiqim — eng ko‘p o‘sgan turi bilan', () => {
    const f = judgeExpenseGrowth(
      period({
        expenses: 4_500_000,
        byCategory: { chemicals: 3_500_000, rent: 1_000_000 },
      }),
      period(),
      w,
      label,
    )!;
    expect(f.title).toBe(
      'Ish haqidan boshqa chiqimlar 50% oshdi — tushum esa deyarli o‘zgarmadi',
    );
    expect(f.facts[1]).toBe(
      "Kimyoviy vositalar: 2 000 000 so'm → 3 500 000 so'm",
    );
  });

  it('mayda summa (tushumning 3% idan kam) hukm qilinmaydi', () => {
    expect(
      judgeExpenseGrowth(
        period({ expenses: 300_000 }),
        period({ expenses: 150_000 }),
        w,
        label,
      ),
    ).toBeNull();
  });
});

describe('sof natija', () => {
  const w = moneyWindows(PayoutRhythm.WEEKLY, '2026-10-27');

  it('barqaror — jim', () => {
    expect(judgeNetResult(period(), period(), w)).toBeNull();
  });

  it('pasaysa — formula va ENG KATTA sababi', () => {
    const f = judgeNetResult(period({ revenue: 14_000_000 }), period(), w)!;
    // 11 mln → 5 mln: −55%
    expect(f.title).toBe(
      "Berilmagan maosh ham qo‘shilsa, foyda 55% kamaydi — 5 000 000 so'm, oldin 11 000 000 so'm",
    );
    expect(f.facts).toContain("Asosiy sabab: tushum 6 000 000 so'mga kamaydi");
    expect(f.severity).toBe('critical');
  });

  it('zarar — har doim jiddiy', () => {
    const f = judgeNetResult(period({ revenue: 8_000_000 }), period(), w)!;
    expect(f.title).toBe(
      "Berilmagan maosh ham qo‘shilsa, oxirgi 4 hafta zarar bilan yakunlandi — 1 000 000 so'm zarar",
    );
    expect(f.severity).toBe('critical');
  });
});
