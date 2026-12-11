import { readFileSync } from 'fs';
import { join } from 'path';
import {
  buildAccountStatement,
  ledgerEvents,
  reconcileEvents,
  statementEffect,
  summarizeMonths,
  summarizePeriod,
  type PeriodSummary,
  type StatementEvent,
} from './account-statement';

const ev = (
  kind: StatementEvent['kind'],
  day: string,
  amount: number,
  extra: Partial<StatementEvent> = {},
): StatementEvent => ({ kind, day, amount, ...extra });

describe('xodim hisobi — oylik ko‘chirma', () => {
  const events: StatementEvent[] = [
    ev('work', '2026-08-30', 100_000),
    ev('payout', '2026-08-31', 40_000),
    ev('work', '2026-09-19', 164_500),
    ev('work', '2026-09-21', 168_400),
    ev('penalty', '2026-09-21', 10_000),
    ev('payout', '2026-09-21', 50_000),
    ev('bonus', '2026-09-20', 150_000, { paidOut: true }),
  ];
  // Hozirgi qoldiq = barcha qatorlar yig'indisi (60 000 avgustdan).
  const balance = events.reduce((s, e) => s + statementEffect(e), 0);

  it('joriy oyda oxirgi qoldiq = xodim qoldig‘i', () => {
    const s = buildAccountStatement({ balance, month: '2026-09', events });
    expect(s.closing).toBe(balance);
    expect(s.opening).toBe(60_000);
  });

  it('oy boshi + qatorlar = oy oxiri; o‘tgan oy keyingisiga ulanadi', () => {
    const aug = buildAccountStatement({ balance, month: '2026-08', events });
    const sep = buildAccountStatement({ balance, month: '2026-09', events });
    expect(aug.opening).toBe(0);
    expect(aug.closing).toBe(sep.opening);
  });

  it('kunlar yangisi tepada, har kun oxiridagi qoldiq bilan', () => {
    const s = buildAccountStatement({ balance, month: '2026-09', events });
    expect(s.days.map((d) => d.day)).toEqual([
      '2026-09-21',
      '2026-09-20',
      '2026-09-19',
    ]);
    expect(s.days[0].closing).toBe(s.closing);
    // Kun ichida: avval ish, keyin jarima, oxirida berilgan pul.
    expect(s.days[0].rows.map((r) => r.kind)).toEqual([
      'work',
      'penalty',
      'payout',
    ]);
  });

  it('naqd berilgan mukofot — bitta qator, qoldiqqa ta‘siri 0, lekin «berildi» ga kiradi', () => {
    const s = buildAccountStatement({ balance, month: '2026-09', events });
    const day20 = s.days.find((d) => d.day === '2026-09-20')!;
    expect(day20.rows).toHaveLength(1);
    expect(s.totals.bonus).toBe(150_000);
    expect(s.totals.paid).toBe(200_000);
    expect(s.totals.earned).toBe(332_900);
  });

  it('farq tuzatish qatori bo‘lib qo‘shiladi, tiyin farqi esa oxirgi qatorga', () => {
    const base = [ev('work', '2026-09-01', 100_000)];
    expect(reconcileEvents(base, 100_000.4, '2026-09-30', 'sealed')).toEqual([
      ev('work', '2026-09-01', 100_000.4),
    ]);
    const withDiff = reconcileEvents(base, 90_000, '2026-09-30', 'sealed');
    expect(withDiff).toHaveLength(2);
    expect(statementEffect(withDiff[1])).toBe(-10_000);
  });
});

describe('bekor qilingan mukofot/jarima', () => {
  it('asl qator o‘z kunida qoladi, qoldiqqa bekor qilingan kunda qaytadi', () => {
    const events: StatementEvent[] = [
      ev('work', '2026-08-10', 100_000),
      ev('penalty', '2026-08-20', 30_000),
      ev('cancellation', '2026-09-05', 30_000, { of: 'penalty' }),
    ];
    const balance = events.reduce((s, e) => s + statementEffect(e), 0);
    expect(balance).toBe(100_000);
    const aug = buildAccountStatement({ balance, month: '2026-08', events });
    const sep = buildAccountStatement({ balance, month: '2026-09', events });
    // O'tgan oy o'zgarmaydi: avgust oxiri 70 000 bo'lib qoladi.
    expect(aug.closing).toBe(70_000);
    expect(sep.opening).toBe(70_000);
    expect(sep.closing).toBe(100_000);
    expect(sep.totals.cancelled).toBe(30_000);
  });

  it('mukofot bekor qilinsa qoldiq kamayadi', () => {
    expect(
      statementEffect(
        ev('cancellation', '2026-09-05', 50_000, { of: 'bonus' }),
      ),
    ).toBe(-50_000);
  });
});

describe('ko‘chirma servisga ulangan', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  it('getStatement qoldiqni hisob bilan BIR manbadan oladi', () => {
    const body = service.slice(service.indexOf('async getStatement('));
    expect(body).toContain('this.loadAccountCore(');
    expect(body).toContain('buildStatementRange(');
    expect(body).toContain('reconcileEvents(');
  });
});

describe('yakunlanmagan buyurtmadagi ish — «kutilmoqda» (faqat haydovchi va operator)', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const body = service.slice(
    service.indexOf('  private async pendingWorkOf('),
    service.indexOf("  /** Hisob-kitob qatori → ko'chirma qatorlari"),
  );

  it('faqat OCHIQ buyurtmalar va to‘lanmagan ish', () => {
    expect(body).toContain('status: Not(In(done))');
    expect(body).toContain('pickupPayrollId: IsNull()');
    expect(body).toContain('deliveryPayrollId: IsNull()');
    expect(body).toContain('operatorPayrollId: IsNull()');
  });

  it('SEX ISHI kutmaydi — ish tugagan kuni hisobga tushadi', () => {
    // Yuvuvchi/qadoqlovchi puli buyurtma yopilishini kutmaydi: «kutilmoqda»
    // faqat buyurtma SUMMASIDAN hisoblanadigan haq (haydovchi, operator).
    expect(body).not.toContain('this.workLogRepo');
    const compute = service.slice(
      service.indexOf('  private async computeEmployeePay('),
      service.indexOf('    // 1b) Qayta yuvish jarimasi'),
    );
    expect(compute).toContain("'log.completedAt BETWEEN :from AND :to'");
    expect(compute).not.toContain('ord.status = :orderStatus');
    expect(compute).toContain('credit?.(log.workerId, log.completedAt');
  });

  it('haq qoidasi hisob-kitob bilan bir xil manbadan', () => {
    expect(body).toContain('this.resolveRates(');
    // Operatorning minimal summa sharti — yakunda o'tmasa va'da qilinmaydi.
    expect(body).toContain('minAmount > 0 && orderMinCheckAmount(o) < minAmount');
  });

  it('qoldiqqa KIRMAYDI — faqat ko‘chirmada alohida', () => {
    const core = service.slice(
      service.indexOf('  private async loadAccountCore('),
      service.indexOf('  async getStatement('),
    );
    expect(core).not.toContain('pendingWorkOf');
    expect(service).toContain(
      'target === pv.current ? await this.pendingWorkOf(workerId) : null',
    );
  });
});

describe('ro‘yxat va «Hammasi» — ko‘chirma bilan BIR formula', () => {
  const events: StatementEvent[] = [
    ev('salary', '2026-08-15', 200_000),
    ev('work', '2026-08-20', 50_000),
    ev('payout', '2026-08-31', 100_000),
    ev('daily', '2026-09-02', 80_000),
    ev('penalty', '2026-09-05', 20_000),
    ev('bonus', '2026-09-06', 30_000, { paidOut: true }),
    ev('bonus', '2026-09-07', 15_000),
    ev('cancellation', '2026-09-08', 15_000, { of: 'bonus' }),
    ev('cancellation', '2026-09-09', 20_000, { of: 'penalty' }),
    ev('expense', '2026-09-10', 12_000),
  ];
  const balance = events.reduce((s, e) => s + statementEffect(e), 0);
  const equation = (p: PeriodSummary) =>
    p.opening +
    p.totals.salary +
    p.totals.earned +
    (p.totals.bonus - p.totals.cancelledBonus) -
    (p.totals.penalty - p.totals.cancelledPenalty) +
    p.totals.expenses -
    p.totals.paid;

  it('qator tenglamasi: oy boshi + … − berildi = oy oxiri (so‘mma-so‘m)', () => {
    for (const p of [
      summarizePeriod(balance, events, '2026-09-01', '2026-09-31'),
      summarizePeriod(balance, events, '2026-08-01', '2026-08-31'),
      summarizePeriod(balance, events, null, '2026-09-30'),
    ]) {
      expect(equation(p)).toBeCloseTo(p.closing, 2);
    }
  });

  it('oy xulosasi hisob sahifasidagi ko‘chirma bilan AYNAN teng', () => {
    const st = buildAccountStatement({ balance, month: '2026-09', events });
    const sum = summarizePeriod(balance, events, '2026-09-01', '2026-09-31');
    expect(sum.opening).toBe(st.opening);
    expect(sum.closing).toBe(st.closing);
    expect(sum.totals).toEqual(st.totals);
  });

  it('«Hammasi» — boshidan, oy boshi 0, oxiri bugungi qoldiq', () => {
    const all = summarizePeriod(balance, events, null, '2026-09-30');
    expect(all.opening).toBe(0);
    expect(all.closing).toBe(balance);
  });

  it('oylar jadvali: yangisi tepada, har oy oxiri keyingisining boshi', () => {
    const months = summarizeMonths(balance, events, '2026-08', '2026-09');
    expect(months.map((m) => m.month)).toEqual(['2026-09', '2026-08']);
    expect(months[1].closing).toBe(months[0].opening);
    expect(months[0].closing).toBe(balance);
  });

  it('naqd mukofotning to‘lovi alohida «berildi» qatori bo‘lmaydi', () => {
    const out = ledgerEvents({
      adjustments: [
        {
          id: 'a',
          isBonus: true,
          amount: 50,
          day: '2026-09-01',
          employeePaymentId: 'p1',
          cancelledDay: null,
        },
        {
          id: 'b',
          isBonus: false,
          amount: 10,
          day: '2026-09-02',
          employeePaymentId: null,
          cancelledDay: '2026-09-03',
        },
      ],
      payments: [
        { id: 'p1', day: '2026-09-01', amount: 50 },
        { id: 'p2', day: '2026-09-04', amount: 70 },
      ],
      expenses: [{ id: 'e', day: '2026-09-05', amount: 5 }],
    });
    expect(out.map((e) => `${e.kind}:${e.id}`)).toEqual([
      'bonus:a',
      'penalty:b',
      'cancellation:b:cancel',
      'payout:p2',
      'expense:e',
    ]);
    expect(out[0].paidOut).toBe(true);
  });

  it('ro‘yxat va ko‘chirma hodisalarni BITTA funksiyadan oladi', () => {
    const src = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
    const statement = src.slice(
      src.indexOf('async getStatement('),
      src.indexOf('private async pendingWorkOf('),
    );
    const list = src.slice(
      src.indexOf('private async periodSummaries('),
      src.indexOf('private async companyFirstMonth('),
    );
    for (const body of [statement, list]) {
      expect(body).toMatch(/ledgerEvents\(/);
      expect(body).toMatch(/earningEventsFor\(/);
    }
    expect(list).toMatch(/summarizePeriod\(/);
  });
});
