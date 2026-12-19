import type {
  DeadlineClosedOutcome,
  DeadlineSource,
  DeadlineUrgency,
} from '@/modules/orders/utils/deadline-urgency';

export type DeadlineSignal = { key: string; tone: 'danger' | 'warning' | 'success' };

const SUFFIX: Record<DeadlineSource, string> = {
  visit: 'Visit',
  promise: 'Promise',
  delivery: 'Delivery',
};

/** Muddat signali matni — belgi (`DeadlineBadge`) va telefon kartasi bir xil gapirsin. */
export function deadlineSignal({
  urgency,
  source,
  closedOutcome,
}: {
  urgency: DeadlineUrgency;
  source: DeadlineSource | null;
  closedOutcome: DeadlineClosedOutcome | null;
}): DeadlineSignal | null {
  if (closedOutcome) {
    // `visit` bu yerga tushmaydi: joyida yuvishda yopilish natijasi yo'q.
    const suffix = source === 'delivery' ? 'Delivery' : 'Promise';
    return closedOutcome === 'late'
      ? { key: `orderDeadline.late${suffix}`, tone: 'danger' }
      : { key: `orderDeadline.onTime${suffix}`, tone: 'success' };
  }
  const suffix = source ? SUFFIX[source] : '';
  if (urgency === 'overdue') return { key: `orderDeadline.overdue${suffix}`, tone: 'danger' };
  if (urgency === 'today') return { key: `orderDeadline.today${suffix}`, tone: 'warning' };
  return null;
}
