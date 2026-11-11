import type { DriverTask } from '../types/order.types';
import { driverStopState } from './driver-stop';

/**
 * Yig'ilgan reys kartasidagi BITTA keyingi amal + ixtiyoriy bekor.
 * Buyum/to'lov — ochilgan kartada.
 */
export type CompactDriverAction =
  | { kind: 'claim'; phase: 'pickup' | 'delivery' }
  | { kind: 'en_route_pickup' }
  | { kind: 'arrived' }
  | { kind: 'claim_workshop'; staffAlreadyHanded: boolean }
  | { kind: 'start_delivery' }
  | null;

/** Qabulni qaytarish, o‘z so‘rovini bekor yoki sex topshirigini rad. */
export type CompactDriverUndo =
  | { kind: 'release_claim'; pinned: boolean }
  | { kind: 'undo_driver_dispatch' }
  | { kind: 'reject_staff' }
  | null;

type CompactInput = {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
  stage?: string;
  readOnly?: boolean;
};

export function resolveCompactDriverAction(
  input: CompactInput,
): CompactDriverAction {
  const { task, phase, stage, readOnly = false } = input;
  if (readOnly) return null;

  const canClaim =
    (phase === 'pickup' && task.status === 'pending' && !task.driverId) ||
    (phase === 'delivery' &&
      task.status === 'ready_for_delivery' &&
      !task.deliveryDriverId);
  if (canClaim) return { kind: 'claim', phase };

  if (
    phase === 'pickup' &&
    task.status === 'pending' &&
    task.isAssignedToMe
  ) {
    return { kind: 'en_route_pickup' };
  }

  if (driverStopState(task, phase, stage) === 'en_route' && task.isAssignedToMe) {
    return { kind: 'arrived' };
  }

  if (
    phase === 'delivery' &&
    task.status === 'ready_for_delivery' &&
    task.isAssignedToMe &&
    !task.workshopReleasedAt
  ) {
    if (task.workshopDispatchDriverAt) return null;
    return {
      kind: 'claim_workshop',
      staffAlreadyHanded: Boolean(task.workshopDispatchStaffAt),
    };
  }

  if (
    phase === 'delivery' &&
    task.status === 'ready_for_delivery' &&
    task.isAssignedToMe &&
    !!task.workshopReleasedAt
  ) {
    return { kind: 'start_delivery' };
  }

  return null;
}

/** To'liq kartadagi bekor tugmalari bilan bir xil. */
export function resolveCompactDriverUndo(input: CompactInput): CompactDriverUndo {
  const { task, phase, readOnly = false } = input;
  if (readOnly || !task.isAssignedToMe) return null;

  const pinned = task.assignSource === 'manual';

  // O‘zi «Qabul qilish» bosgan — sex kutayotganda so‘rovni bekor.
  if (
    phase === 'delivery' &&
    task.status === 'ready_for_delivery' &&
    !task.workshopReleasedAt &&
    !!task.workshopDispatchDriverAt
  ) {
    return { kind: 'undo_driver_dispatch' };
  }

  if (
    phase === 'delivery' &&
    task.status === 'ready_for_delivery' &&
    !task.workshopReleasedAt &&
    !task.workshopDispatchDriverAt &&
    !!task.workshopDispatchStaffAt
  ) {
    return { kind: 'reject_staff' };
  }

  if (phase === 'pickup' && task.status === 'pending') {
    return { kind: 'release_claim', pinned };
  }

  if (
    phase === 'delivery' &&
    task.status === 'ready_for_delivery' &&
    !task.workshopReleasedAt &&
    !task.workshopDispatchDriverAt &&
    !task.workshopDispatchStaffAt
  ) {
    return { kind: 'release_claim', pinned };
  }

  return null;
}
