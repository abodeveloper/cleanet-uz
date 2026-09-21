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

describe('ko‘chirma servisga ulangan', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  it('getStatement qoldiqni hisob bilan BIR manbadan oladi', () => {
    const body = service.slice(service.indexOf('async getStatement('));
    expect(body).toContain('this.loadAccountCore(');
    expect(body).toContain('buildAccountStatement(');
    expect(body).toContain('reconcileEvents(');
  });
});
