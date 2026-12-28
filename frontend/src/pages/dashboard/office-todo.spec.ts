import { describe, expect, it } from 'vitest';
import type { InsightFinding } from '@/modules/insights';
import type { LogisticsSummary } from '@/modules/operations';
import { officeTodo, waitingRows } from './office-todo';

const t = (key: string, p?: Record<string, string | number>) =>
  key.replace('roleHome.', '') + (p ? `(${Object.values(p).join('|')})` : '');
const label = (href: string) => `sahifa:${href}`;
const finding = (checkId: string, severity: InsightFinding['severity'] = 'critical') =>
  ({ id: `f-${checkId}`, checkId, severity, title: checkId, facts: ['dalil'], href: '/x' }) as InsightFinding;
const keys = (facts: Parameters<typeof officeTodo>[0]) => officeTodo(facts, t, label).rows.map((r) => r.key);

const trips = (over: Partial<LogisticsSummary>): LogisticsSummary => ({
  yours: 0,
  raised: false,
  kinds: [],
  office: 0,
  field: 0,
  ...over,
});

describe('logistika — bitta qator', () => {
  const row = (over: Partial<LogisticsSummary>) =>
    officeTodo({ logistics: trips(over) }, t, label).rows[0];

  it('rahbarga chiqqani qizil, ikki tur nomi bilan, qolganini kim hal qilayotgani izohda', () => {
    const r = row({
      yours: 6,
      raised: true,
      kinds: [
        { kind: 'visit_failed', count: 2 },
        { kind: 'driver_overdue', count: 1 },
        { kind: 'absent_holds', count: 3 },
      ],
      office: 9,
      field: 6,
    });
    expect(r).toMatchObject({ tone: 'red', title: 'todo.logistics.raised(6)', to: '/operations/logistics' });
    expect(r.text).toBe(
      'operations.logistics.solve.group.visit_failed.title(2), operations.logistics.solve.group.driver_overdue.title(1), todo.logistics.more(3). todo.logistics.rest(15)',
    );
  });

  it('operatorsiz korxona: ish rahbarni kutyapti, qolgani haydovchida', () => {
    const r = row({ yours: 1, kinds: [{ kind: 'visit_failed', count: 1 }], field: 1 });
    expect(r.title).toBe('todo.logistics.title(1)');
    expect(r.text).toContain('todo.logistics.restField(1)');
  });

  it('faqat kuzatadigan menejerga «sizni kutyapti» deyilmaydi', () => {
    const logistics = { ...trips({ yours: 4 }), watching: true };
    expect(officeTodo({ logistics }, t, label).rows[0].title).toBe('todo.logistics.watching(4)');
  });

  it('boshqalar hal qilyapti: kulrang, «sizni kutyapti» soniga kirmaydi va «joyida» ham deyilmaydi', () => {
    const { rows, clear } = officeTodo({ logistics: trips({ office: 9, field: 6 }), warehouse: 0 }, t, label);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tone: 'none', title: 'todo.logistics.others(15)' });
    expect(waitingRows(rows)).toEqual([]);
    expect(clear).not.toContain('logistics');
  });
});

describe('rahbar va menejer: «Hal qilish kerak»', () => {
  it('jonli soni bor soha tahlildan ikkinchi marta yozilmaydi — nol bo‘lsa ham', () => {
    // «668 ta kechikmoqda» yonida yashil «Hammasi jadval bo'yicha» turardi.
    expect(keys({ late: { count: 11, oldest: null }, findings: [finding('overdue_open')] })).toEqual(['late']);
    expect(keys({ late: { count: 0, oldest: null }, findings: [finding('overdue_open')] })).toEqual([]);
    // Soni kelmagan yoki bu rolga tegishli emas — tahlil gapi qoladi.
    expect(keys({ findings: [finding('overdue_open'), finding('rewash', 'warning'), finding('season', 'info')] })).toEqual([
      'f-overdue_open',
      'f-rewash',
    ]);
  });

  it('kechikkanlar tugmasi aynan kechikkanlarni ochadi', () => {
    const [row] = officeTodo({ late: { count: 11, oldest: { orderNumber: 1, days: 12 } } }, t, label).rows;
    expect(row).toMatchObject({ to: '/orders?deadline=overdue', tone: 'red', text: 'todo.late.text(1|12)' });
  });

  it('joyida bo‘lganlar bitta gapda; noma’lum soha «joyida» deyilmaydi', () => {
    const { rows, clear } = officeTodo(
      { late: { count: 0, oldest: null }, logistics: trips({}), warehouse: 2 },
      t,
      label,
    );
    expect(rows.map((r) => r.key)).toEqual(['warehouse']);
    expect(clear).toContain('todo.late.clear');
    expect(clear).toContain('todo.logistics.clear');
    expect(clear).not.toContain('leads');
    expect(officeTodo({}, t, label)).toEqual({ rows: [], clear: null });
  });
});
