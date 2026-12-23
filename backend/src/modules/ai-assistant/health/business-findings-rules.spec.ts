import {
  compareOpenFindings,
  diffFindings,
  needsAttention,
} from './business-findings-rules';
import type { HealthFinding } from './business-health-rules';

const f = (
  id: string,
  severity: HealthFinding['severity'] = 'warning',
): HealthFinding => ({
  id,
  area: 'workshop',
  severity,
  title: id,
  facts: [],
  action: '',
});

describe('topilmaning hayot sikli', () => {
  const all: HealthFinding['area'][] = ['workshop', 'quality', 'money'];

  it('yangisi ochiladi, borida davom etadi, yo‘qolgani yopiladi', () => {
    const diff = diffFindings(
      [
        {
          id: 'o1',
          checkId: 'rewash',
          area: 'quality',
          severity: 'warning',
          acknowledged: false,
        },
        {
          id: 'o2',
          checkId: 'debt',
          area: 'money',
          severity: 'warning',
          acknowledged: true,
        },
      ],
      [f('rewash'), f('stuck_stage')],
      [],
      all,
    );
    expect(diff.opened.map((x) => x.id)).toEqual(['stuck_stage']);
    expect(diff.continued).toEqual([
      { id: 'o1', finding: f('rewash'), escalated: false },
    ]);
    expect(diff.resolved).toEqual(['o2']);
  });

  it('daraja oshsa — escalated', () => {
    const diff = diffFindings(
      [
        {
          id: 'o1',
          checkId: 'rewash',
          area: 'quality',
          severity: 'warning',
          acknowledged: true,
        },
      ],
      [f('rewash', 'critical')],
      [],
      all,
    );
    expect(diff.continued[0].escalated).toBe(true);
  });

  it('daraja pasaysa — escalated emas', () => {
    const diff = diffFindings(
      [
        {
          id: 'o1',
          checkId: 'rewash',
          area: 'quality',
          severity: 'critical',
          acknowledged: true,
        },
      ],
      [f('rewash', 'warning')],
      [],
      all,
    );
    expect(diff.continued[0].escalated).toBe(false);
  });

  it('yiqilgan tekshiruv topilmani yopmaydi', () => {
    const diff = diffFindings(
      [
        {
          id: 'o2',
          checkId: 'debt',
          area: 'money',
          severity: 'warning',
          acknowledged: false,
        },
      ],
      [],
      ['debt'],
      all,
    );
    expect(diff.resolved).toEqual([]);
  });

  it('tahlil qamramagan soha (menejer — pul) yopilmaydi', () => {
    const diff = diffFindings(
      [
        {
          id: 'o2',
          checkId: 'debt',
          area: 'money',
          severity: 'warning',
          acknowledged: false,
        },
      ],
      [],
      [],
      ['workshop', 'quality'],
    );
    expect(diff.resolved).toEqual([]);
  });

  it('ertalabki xabarga: ma’lumot va ko‘rilgani kirmaydi', () => {
    expect(needsAttention(f('a', 'info'), false)).toBe(false);
    expect(needsAttention(f('a', 'warning'), true)).toBe(false);
    expect(needsAttention(f('a', 'critical'), false)).toBe(true);
  });
});

describe('ochiq muammolar tartibi', () => {
  const at = (
    checkId: string,
    firstSeenAt = '2026-12-23',
    severity: HealthFinding['severity'] = 'critical',
  ) => ({ checkId, firstSeenAt, severity });

  it('bir vaqtda topilganlar har safar bir xil: avval kimdir kutayotgani', () => {
    const list = [
      at('net_result'),
      at('expense_growth'),
      at('debt'),
      at('overdue_open'),
      at('payroll_overdue'),
      at('rewash', '2026-12-01', 'warning'),
      at('losses', '2026-12-20'),
    ];
    const ids = (x: typeof list) =>
      [...x].sort(compareOpenFindings).map((f) => f.checkId);
    expect(ids(list)).toEqual([
      'losses',
      'payroll_overdue',
      'overdue_open',
      'debt',
      'expense_growth',
      'net_result',
      'rewash',
    ]);
    expect(ids([...list].reverse())).toEqual(ids(list));
  });
});
