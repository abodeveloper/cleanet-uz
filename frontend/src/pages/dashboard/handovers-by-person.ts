import type { PendingHandoverPayment } from '@/modules/payments';

export type HandoverPerson = {
  id: string;
  name: string | null;
  role: string | null;
  amount: number;
  count: number;
  /** Eng eski to'lov — pul qachondan beri xodimda. */
  oldest: string;
};

/** Topshirilmagan to'lovlar — har odam bitta qator, ko'p pul turgani birinchi. */
export function handoversByPerson(payments: PendingHandoverPayment[]): HandoverPerson[] {
  const people = new Map<string, HandoverPerson>();
  for (const p of payments) {
    // Kim yig'gani yozilmagan eski to'lovlar bitta qatorga yig'iladi.
    const id = p.collectedBy?.id ?? 'unknown';
    const row = people.get(id) ?? {
      id,
      name: p.collectedBy?.fullName ?? null,
      role: p.collectedBy?.role ?? null,
      amount: 0,
      count: 0,
      oldest: p.createdAt,
    };
    row.amount += Number(p.amount);
    row.count += 1;
    if (Date.parse(p.createdAt) < Date.parse(row.oldest)) row.oldest = p.createdAt;
    people.set(id, row);
  }
  return [...people.values()].sort((a, b) => b.amount - a.amount);
}
