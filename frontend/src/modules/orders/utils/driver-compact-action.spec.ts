import { describe, expect, it } from 'vitest';
import {
  resolveCompactDriverAction,
  resolveCompactDriverUndo,
} from './driver-compact-action';
import type { DriverTask } from '../types/order.types';

function task(partial: Partial<DriverTask> & Pick<DriverTask, 'id' | 'status'>): DriverTask {
  return {
    orderNumber: 1,
    isAssignedToMe: false,
    items: [],
    ...partial,
  } as DriverTask;
}

describe('resolveCompactDriverAction', () => {
  it('navbatdan olish', () => {
    expect(
      resolveCompactDriverAction({
        task: task({ id: '1', status: 'pending', driverId: null }),
        phase: 'pickup',
      }),
    ).toEqual({ kind: 'claim', phase: 'pickup' });
  });

  it('yo‘ldaman — olib kelish', () => {
    expect(
      resolveCompactDriverAction({
        task: task({
          id: '1',
          status: 'pending',
          driverId: 'u1',
          isAssignedToMe: true,
        }),
        phase: 'pickup',
        stage: 'assigned',
      }),
    ).toEqual({ kind: 'en_route_pickup' });
  });

  it('yetib keldim — yo‘lda', () => {
    expect(
      resolveCompactDriverAction({
        task: task({
          id: '1',
          status: 'in_transit',
          isAssignedToMe: true,
          arrivedAt: null,
          items: [],
        }),
        phase: 'pickup',
        stage: 'en_route',
      }),
    ).toEqual({ kind: 'arrived' });
  });

  it('sexdan qabul', () => {
    expect(
      resolveCompactDriverAction({
        task: task({
          id: '1',
          status: 'ready_for_delivery',
          deliveryDriverId: 'u1',
          isAssignedToMe: true,
          workshopReleasedAt: null,
          workshopDispatchDriverAt: null,
          workshopDispatchStaffAt: '2026-01-01',
        }),
        phase: 'delivery',
        stage: 'assigned',
      }),
    ).toEqual({ kind: 'claim_workshop', staffAlreadyHanded: true });
  });

  it('sex kutayotganda asosiy tugma yo‘q — bekor bor', () => {
    const input = {
      task: task({
        id: '1',
        status: 'ready_for_delivery' as const,
        deliveryDriverId: 'u1',
        isAssignedToMe: true,
        workshopReleasedAt: null,
        workshopDispatchDriverAt: '2026-01-01',
      }),
      phase: 'delivery' as const,
      stage: 'assigned',
    };
    expect(resolveCompactDriverAction(input)).toBeNull();
    expect(resolveCompactDriverUndo(input)).toEqual({
      kind: 'undo_driver_dispatch',
    });
  });

  it('yetkazishni boshlash', () => {
    expect(
      resolveCompactDriverAction({
        task: task({
          id: '1',
          status: 'ready_for_delivery',
          deliveryDriverId: 'u1',
          isAssignedToMe: true,
          workshopReleasedAt: '2026-01-01',
        }),
        phase: 'delivery',
        stage: 'assigned',
      }),
    ).toEqual({ kind: 'start_delivery' });
  });

  it('qabulni qaytarish — yo‘lga chiqishdan oldin', () => {
    expect(
      resolveCompactDriverUndo({
        task: task({
          id: '1',
          status: 'pending',
          driverId: 'u1',
          isAssignedToMe: true,
          assignSource: 'claim',
        }),
        phase: 'pickup',
        stage: 'assigned',
      }),
    ).toEqual({ kind: 'release_claim', pinned: false });
  });

  it('sex topshirigini rad etish', () => {
    expect(
      resolveCompactDriverUndo({
        task: task({
          id: '1',
          status: 'ready_for_delivery',
          deliveryDriverId: 'u1',
          isAssignedToMe: true,
          workshopReleasedAt: null,
          workshopDispatchDriverAt: null,
          workshopDispatchStaffAt: '2026-01-01',
        }),
        phase: 'delivery',
        stage: 'assigned',
      }),
    ).toEqual({ kind: 'reject_staff' });
  });
});
