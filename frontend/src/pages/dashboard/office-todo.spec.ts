import { describe, expect, it } from 'vitest';
import type { InsightFinding } from '@/modules/insights';
import { officeTodo } from './office-todo';

const t = (key: string, p?: Record<string, string | number>) =>
  key.replace('roleHome.', '') + (p ? `(${Object.values(p).join('|')})` : '');
const label = (href: string) => `sahifa:${href}`;
const finding = (checkId: string, severity: InsightFinding['severity'] = 'critical') =>
  ({ id: `f-${checkId}`, checkId, severity, title: checkId, facts: ['dalil'], href: '/x' }) as InsightFinding;
const keys = (facts: Parameters<typeof officeTodo>[0]) => officeTodo(facts, t, label).rows.map((r) => r.key);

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
    const { rows, clear } = officeTodo({ late: { count: 0, oldest: null }, delivery: 0, warehouse: 2 }, t, label);
    expect(rows.map((r) => r.key)).toEqual(['warehouse']);
    expect(clear).toContain('todo.late.clear');
    expect(clear).toContain('todo.delivery.clear');
    expect(clear).not.toContain('leads');
    expect(officeTodo({}, t, label)).toEqual({ rows: [], clear: null });
  });
});
