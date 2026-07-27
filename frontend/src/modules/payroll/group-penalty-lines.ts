import type { PayrollPenaltyLine, RewashPenaltyMode } from './types';

export type PenaltyPeriodKind = 'closed' | 'open';

export interface PenaltyPeriodGroup {
  key: string;
  kind: PenaltyPeriodKind;
  payrollId: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  ruleMode: RewashPenaltyMode | null;
  ruleFixedAmount: string | null;
  ruleFreeQuota: number | null;
  ruleThresholdPercent: number | null;
  totalAmount: number;
  lines: PayrollPenaltyLine[];
}

/**
 * Yopilgan oyliklar (davr bo‘yicha) + oxirida ochiq (joriy sozlama).
 */
export function groupPenaltyLines(
  lines: PayrollPenaltyLine[],
): PenaltyPeriodGroup[] {
  if (!lines.length) return [];

  const closed = new Map<string, PayrollPenaltyLine[]>();
  const open: PayrollPenaltyLine[] = [];

  for (const line of lines) {
    if (line.locked && line.payrollId) {
      const list = closed.get(line.payrollId) ?? [];
      list.push(line);
      closed.set(line.payrollId, list);
    } else if (line.locked) {
      // Eski yozuvlar — payrollId yo‘q, lekin locked
      const key = `locked:${line.periodFrom ?? ''}:${line.periodTo ?? ''}`;
      const list = closed.get(key) ?? [];
      list.push(line);
      closed.set(key, list);
    } else {
      open.push(line);
    }
  }

  const groups: PenaltyPeriodGroup[] = [];

  const closedEntries = [...closed.entries()].sort((a, b) => {
    const aTo = a[1][0]?.periodTo ?? a[1][0]?.returnedAt ?? '';
    const bTo = b[1][0]?.periodTo ?? b[1][0]?.returnedAt ?? '';
    return new Date(aTo).getTime() - new Date(bTo).getTime();
  });

  for (const [key, groupLines] of closedEntries) {
    const first = groupLines[0];
    groups.push({
      key: `closed:${key}`,
      kind: 'closed',
      payrollId: first.payrollId ?? null,
      periodFrom: first.periodFrom ?? null,
      periodTo: first.periodTo ?? null,
      ruleMode: first.ruleMode ?? null,
      ruleFixedAmount: first.ruleFixedAmount ?? null,
      ruleFreeQuota: first.ruleFreeQuota ?? null,
      ruleThresholdPercent: first.ruleThresholdPercent ?? null,
      totalAmount: sumAmounts(groupLines),
      lines: sortLines(groupLines),
    });
  }

  if (open.length) {
    const first = open[0];
    groups.push({
      key: 'open',
      kind: 'open',
      payrollId: null,
      periodFrom: null,
      periodTo: null,
      ruleMode: first.ruleMode ?? null,
      ruleFixedAmount: first.ruleFixedAmount ?? null,
      ruleFreeQuota: first.ruleFreeQuota ?? null,
      ruleThresholdPercent: first.ruleThresholdPercent ?? null,
      totalAmount: sumAmounts(open),
      lines: sortLines(open),
    });
  }

  return groups;
}

function sumAmounts(lines: PayrollPenaltyLine[]) {
  return lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
}

function sortLines(lines: PayrollPenaltyLine[]) {
  return [...lines].sort(
    (a, b) =>
      new Date(a.returnedAt).getTime() - new Date(b.returnedAt).getTime(),
  );
}
