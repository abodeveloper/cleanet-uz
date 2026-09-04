import type { DriverTask } from '../types/order.types';

/** Haydovchi olib kelish yakunlangan, lekin sex qabuli kutilmoqda. */
export function isDriverPickupPendingIntake(task: Pick<DriverTask, 'status'>) {
  return task.status === 'pending_intake';
}

/** Haydovchi kartasidagi status badge kaliti. */
export function getDriverTaskStatusKey(
  task: DriverTask,
  phase: 'pickup' | 'delivery',
  stage?: string,
): string {
  if (phase === 'pickup') {
    if (stage === 'picked_up') {
      return isDriverPickupPendingIntake(task)
        ? 'driver_pickup_pending_intake'
        : 'driver_pickup_accepted';
    }
    if (stage === 'in_van') return 'driver_pickup_in_van';
    if (task.status === 'in_transit') return 'driver_pickup_en_route';
    return 'driver_pickup_pending';
  }
  if (task.status === 'ready_for_delivery') return 'driver_delivery_scheduled';
  if (
    task.items.length > 0 &&
    task.items.every((item) => item.itemStatus === 'completed')
  ) {
    return 'driver_delivery_done';
  }
  if (stage === 'delivered') return 'driver_delivery_done';
  if (task.status === 'out_for_delivery') return 'driver_delivery_en_route';
  return task.status;
}

/** Haydovchi karta vaqt yorlig‘i — tab bosqichiga mos (status emas). */
export function getDriverElapsedContext(
  phase: 'pickup' | 'delivery',
  stage?: string,
):
  | 'pickup_wait'
  | 'pickup_assigned'
  | 'pickup_in_van'
  | 'en_route'
  | 'delivery_wait'
  | 'delivery_assigned' {
  if (phase === 'pickup') {
    if (stage === 'in_van') return 'pickup_in_van';
    if (stage === 'en_route') return 'en_route';
    if (stage === 'assigned') return 'pickup_assigned';
    return 'pickup_wait';
  }
  if (stage === 'en_route') return 'en_route';
  if (stage === 'assigned') return 'delivery_assigned';
  return 'delivery_wait';
}
