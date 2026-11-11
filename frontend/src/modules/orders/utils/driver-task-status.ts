import type { DriverTask } from '../types/order.types';
import { liveItems } from '@/modules/orders/utils/terminal-item';
import type { DeadlineSource } from './deadline-urgency';
import { driverStopState } from './driver-stop';

/** Haydovchi olib kelish yakunlangan, lekin sex qabuli kutilmoqda. */
export function isDriverPickupPendingIntake(task: Pick<DriverTask, 'status'>) {
  return task.status === 'pending_intake';
}

/**
 * Haydovchi kartasida muddat badge'lari qaysi biri kerak.
 *
 * `TimeWindowBadge` yetkazish oralig'ini («… kechikdi») aytganda
 * `DeadlineBadge` `source=delivery` bir xil faktni takrorlaydi
 * («Yetkazish muddati o'tgan») — ikkalasi yonma-yon chalkashtirardi.
 * Va'da (`promise`) boshqa muddat — u qoladi.
 *
 * Reysda taxmin allaqachon «kech yetasiz» desa, oraliq badge ham
 * takrorlanmasin: kelishilgan vaqt kartaning ichida qator bo'lib turadi.
 */
export function driverCardTimingBadges(input: {
  phase: 'pickup' | 'delivery';
  hasTimeWindow: boolean;
  deadlineSource: DeadlineSource | null;
  onRoute: boolean;
  routeLate: boolean;
}): { timeWindow: boolean; deadline: boolean } {
  const timeWindow =
    input.hasTimeWindow && !(input.onRoute && input.routeLate);
  // Yetkazish oralig'i ko'rsatilishi MUMKIN bo'lgan holatda (hatto reys
  // kechikishi yashirsa ham) delivery-source Deadline takrorlanmasin.
  const deadlineCoversSameDelivery =
    input.phase === 'delivery' &&
    input.hasTimeWindow &&
    input.deadlineSource === 'delivery';
  return {
    timeWindow,
    deadline: !deadlineCoversSameDelivery,
  };
}

/**
 * Haydovchi sexga QAYTARDI (mijoz olmadi), sex hali tasdiqlamadi —
 * gilam mashinada bo'lishi mumkin, vazifa haydovchida qoladi.
 */
export function isDriverReturnPendingIntake(
  task: Pick<DriverTask, 'status' | 'returnHandedAt'>,
) {
  return Boolean(task.returnHandedAt) && task.status === 'pending_intake';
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
    // «Mashinada» bo'limida topshirilgan-u tasdiqlanmagan buyurtma ham
    // turadi — mas'uliyat hali haydovchida.
    if (stage === 'in_van') {
      return isDriverPickupPendingIntake(task)
        ? 'driver_pickup_pending_intake'
        : 'driver_pickup_in_van';
    }
    if (task.status === 'in_transit') {
      // Yetib kelgan haydovchi «yo'lda» emas — kartadagi qadam bilan bir xil.
      return driverStopState(task, 'pickup', stage) === 'at_customer'
        ? 'driver_pickup_at_customer'
        : 'driver_pickup_en_route';
    }
    return 'driver_pickup_pending';
  }
  // Sexga qaytarilgan — olib kelishdagi kutish holatining ko'zgusi.
  if (isDriverReturnPendingIntake(task)) {
    return 'driver_delivery_pending_intake';
  }
  if (task.status === 'ready_for_delivery') {
    // Sexdan olingan, hali yo'lga chiqilmagan — buyum mashinada.
    return task.workshopReleasedAt
      ? 'driver_delivery_in_van'
      : 'driver_delivery_scheduled';
  }
  // Chiqib ketgan buyum yetkazilmaydi — «hammasi topshirildi» ni u
  // to'smasligi kerak.
  const live = liveItems(task.items);
  if (live.length > 0 && live.every((item) => item.itemStatus === 'completed')) {
    return 'driver_delivery_done';
  }
  if (stage === 'delivered') return 'driver_delivery_done';
  if (task.status === 'out_for_delivery') {
    return driverStopState(task, 'delivery', stage) === 'at_customer'
      ? 'driver_delivery_at_customer'
      : 'driver_delivery_en_route';
  }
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
  | 'delivery_assigned'
  | 'delivery_in_van' {
  if (phase === 'pickup') {
    if (stage === 'in_van') return 'pickup_in_van';
    if (stage === 'en_route') return 'en_route';
    if (stage === 'assigned') return 'pickup_assigned';
    return 'pickup_wait';
  }
  if (stage === 'in_van') return 'delivery_in_van';
  if (stage === 'en_route') return 'en_route';
  if (stage === 'assigned') return 'delivery_assigned';
  return 'delivery_wait';
}
