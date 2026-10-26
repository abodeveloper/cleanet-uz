import { NOTIFICATION_MESSAGE_KEYS } from '../notifications/notification-messages';
import { watchLevelForType } from '../notifications/notification-levels';
import { topicForType } from '../notifications/notification-topics';
import { notificationEmoji } from '../notifications/notification-emoji';
import {
  buildLogisticsAttentionNotification,
  buildVisitMismatchNotification,
  logisticsAttentionClaimKey,
  logisticsDurationUz,
} from './logistics-attention-notify';
import type { AttentionItem } from './logistics-rules';

const baseOrder = {
  orderId: 'o1',
  orderNumber: 42,
  customerName: 'Nodira',
  phase: 'pickup' as const,
  driverId: 'd1',
  driverName: 'Bekzod',
  minutes: 90,
};

describe('logistics attention → push', () => {
  it('davomiylik o‘zbekcha', () => {
    expect(logisticsDurationUz(45)).toBe('45 daqiqa');
    expect(logisticsDurationUz(90)).toBe('1 soat 30 daqiqa');
  });

  it('claim kaliti buyurtma yoki haydovchi bo‘yicha', () => {
    expect(
      logisticsAttentionClaimKey({
        kind: 'stuck_in_van',
        severity: 'warn',
        ...baseOrder,
      }),
    ).toBe('logistics:stuck_in_van:o1');
    expect(
      logisticsAttentionClaimKey({
        kind: 'signal_lost',
        severity: 'warn',
        driverId: 'd1',
        driverName: 'Bekzod',
        minutes: 20,
      }),
    ).toBe('logistics:signal_lost:d1');
  });

  it('har kind xabar beradi va ulanish to‘liq', () => {
    const kinds: AttentionItem['kind'][] = [
      'unassigned_overdue',
      'absent_holds',
      'driver_overdue',
      'stuck_in_van',
      'stuck_handover',
      'signal_lost',
      'missing_coords',
    ];
    for (const kind of kinds) {
      const item: AttentionItem = {
        kind,
        severity: kind === 'missing_coords' || kind.startsWith('stuck') || kind === 'signal_lost'
          ? 'warn'
          : 'bad',
        ...baseOrder,
        ...(kind === 'absent_holds'
          ? { orderNumbers: [12, 15], orderId: undefined, orderNumber: undefined }
          : {}),
        ...(kind === 'stuck_handover' ? { step: 'handed_over' } : {}),
        ...(kind === 'signal_lost'
          ? { orderId: undefined, orderNumber: undefined, customerName: undefined }
          : {}),
      };
      const n = buildLogisticsAttentionNotification(item);
      expect(n).not.toBeNull();
      const type = n!.type;
      expect(NOTIFICATION_MESSAGE_KEYS).toContain(type);
      expect(topicForType(type)).toBe('logistics');
      expect(watchLevelForType(type)).toBe('problem');
      expect(notificationEmoji({ type })).toBeTruthy();
      expect(n!.data?.msg).toBe(type);
      expect(n!.watch).toBe(true);
    }
  });

  it('tashrif nomuvofiqligi xabari', () => {
    const n = buildVisitMismatchNotification({
      orderId: 'o1',
      orderNumber: 7,
      customerName: 'Ali',
      driverName: 'Bekzod',
      leg: 'delivery',
      distanceM: 620,
    });
    expect(n.type).toBe('logistics_visit_mismatch');
    expect(NOTIFICATION_MESSAGE_KEYS).toContain(n.type);
    expect(topicForType(n.type)).toBe('logistics');
    expect(n.body).toContain('620 m');
  });
});
