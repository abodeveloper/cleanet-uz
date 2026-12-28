import type { LogisticsReport } from './api/operations.api';
import { deskProblems, problemGroups, type DeskProblem, type ProblemKind } from './logistics-problems';

type Board = Pick<LogisticsReport, 'attention' | 'drivers' | 'unassigned' | 'failedVisits'>;

/** Rahbar va menejerning bosh sahifasi: bitta qatorga yetadigan xulosa. */
export type LogisticsSummary = {
  /** Shu odamga aytilgani — uni kutyapti. */
  yours: number;
  /** Hammasi quyi bosqichdan chiqib kelgan («sizga chiqdi»), o'zinikidan emas. */
  raised: boolean;
  kinds: { kind: ProblemKind; count: number }[];
  /** Qolganini kim hal qilyapti. */
  office: number;
  field: number;
};

export function logisticsSummary(report: Board): LogisticsSummary {
  const problems = deskProblems(report);
  const yours = problems.filter((p) => p.holder?.yours);
  const rest = problems.filter((p) => !p.holder?.yours);
  const field = rest.filter(
    (p) => p.holder?.party === 'driver' || p.holder?.party === 'workshop',
  ).length;
  return {
    yours: yours.length,
    raised: yours.length > 0 && yours.every((p) => p.holder?.party === 'owner'),
    kinds: problemGroups(yours).map((g) => ({ kind: g.kind, count: g.problems.length })),
    office: rest.length - field,
    field,
  };
}

/**
 * Operatorning bosh sahifasi: unga aytilgan ishlar. Avval O'ZI ochgan
 * buyurtmalar, keyin operatori yo'qlari, oxirida hamkasbinikilar — ular ham
 * hal qilinishi kerak, lekin birinchi navbatda egasidan kutiladi. Xaritada nuqta
 * yo'qligi har doim oxirida: o'ziniki bo'lsa ham topilmagan mijozdan muhim emas.
 */
export function operatorProblems(report: Board): DeskProblem[] {
  const rank = (p: DeskProblem) =>
    p.kind === 'missing_coords' ? 3 : p.opener === 'me' ? 0 : p.opener ? 2 : 1;
  return deskProblems(report)
    .filter((p) => p.holder?.yours)
    .sort((a, b) => rank(a) - rank(b));
}
