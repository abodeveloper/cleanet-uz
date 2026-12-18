import type { UserRole } from '@/stores/auth-store';
import { isFieldRole } from '@/lib/role-access';
import type { TasksSummary } from '../types/order.types';

/** «Mening vazifalarim» menyusidagi badge — ochiq (bajarilmagan) ishlar soni. */
export function resolveOpenTasksCount(
  role: UserRole | undefined,
  summary: TasksSummary | undefined,
): number {
  if (!role || !isFieldRole(role) || !summary) return 0;

  if (role === 'driver') {
    return (summary.pickupTasks ?? 0) + (summary.deliveryTasks ?? 0);
  }
  if (role === 'on_site_washer') {
    return summary.onSiteTasks ?? 0;
  }

  const queued = summary.queuedItems ?? summary.queueItems ?? 0;
  if (role === 'washer') {
    return queued + (summary.washingItems ?? 0);
  }
  return queued + (summary.dryingItems ?? 0) + (summary.packagingItems ?? 0);
}
