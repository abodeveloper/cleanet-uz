import { readFileSync } from 'fs';
import { join } from 'path';
import {
  buildAccountStatement,
  reconcileEvents,
  statementEffect,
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
    expect(s.days[0]!.closing).toBe(s.closing);
    // Kun ichida: avval ish, keyin jarima, oxirida berilgan pul.
    expect(s.days[0]!.rows.map((r) => r.kind)).toEqual([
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
    expect(statementEffect(withDiff[1]!)).toBe(-10_000);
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
    expect(statementEffect(ev('cancellation', '2026-09-05', 50_000, { of: 'bonus' }))).toBe(-50_000);
  });
});

describe('ko‘chirma servisga ulangan', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  it('getStatement qoldiqni hisob bilan BIR manbadan oladi', () => {
    const body = service.slice(service.indexOf('async getStatement('));
    expect(body).toContain('this.loadAccountCore(');
    expect(body).toContain('buildAccountStatement(');
    expect(body).toContain('reconcileEvents(');
  });
});

describe('yakunlanmagan buyurtmadagi ish — «kutilmoqda»', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const body = service.slice(
    service.indexOf('  private async pendingWorkOf('),
    service.indexOf("  /** Hisob-kitob qatori → ko'chirma qatorlari"),
  );

  it('faqat OCHIQ buyurtmalar va to‘lanmagan ish', () => {
    expect(body).toContain("'ord.status NOT IN (:...done)'");
    expect(body).toContain("'log.paidAt IS NULL'");
    expect(body).toContain('pickupPayrollId: IsNull()');
    expect(body).toContain('deliveryPayrollId: IsNull()');
    expect(body).toContain('operatorPayrollId: IsNull()');
  });

  it('haq qoidasi hisob-kitob bilan bir xil manbadan', () => {
    expect(body).toContain('this.resolveRates(');
    expect(body).toContain('this.logMeasureAndEarn(');
    // Operatorning minimal summa sharti — yakunda o'tmasa va'da qilinmaydi.
    expect(body).toContain('minAmount > 0 && total < minAmount');
  });

  it('qoldiqqa KIRMAYDI — faqat ko‘chirmada alohida', () => {
    const core = service.slice(
      service.indexOf('  private async loadAccountCore('),
      service.indexOf('  async getStatement('),
    );
    expect(core).not.toContain('pendingWorkOf');
    expect(service).toContain('target === currentMonth ? await this.pendingWorkOf(workerId) : null');
  });
});
