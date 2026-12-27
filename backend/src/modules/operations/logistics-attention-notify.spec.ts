import { NOTIFICATION_MESSAGE_KEYS } from '../notifications/notification-messages';
import { watchLevelForType } from '../notifications/notification-levels';
import { topicForType } from '../notifications/notification-topics';
import { notificationEmoji } from '../notifications/notification-emoji';
import {
  buildLogisticsAttentionNotification,
  buildVisitMismatchNotification,
  logisticsAttentionClaimKey,
} from './logistics-attention-notify';
import { logisticsDurationUz } from '../notifications/told-line';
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
    expect(logisticsDurationUz(39 * 60)).toBe('1 kun 15 soat');
  });

  it('claim kaliti ustunga sig‘adi (120 belgi, bosqich qo‘shimchasi bilan)', () => {
    const id = '86832c88-9ece-4213-939c-9c50a04fc084';
    const key = logisticsAttentionClaimKey({
      kind: 'stuck_in_van',
      severity: 'bad',
      orderId: id,
      phase: 'delivery',
      driverId: id,
      startedAt: '2026-12-28T06:20:00.000Z',
      overnight: true,
    })!;
    expect(`${key}:workshop`.length).toBeLessThanOrEqual(120);
  });

  it('claim kaliti buyurtma yoki haydovchi bo‘yicha', () => {
    expect(
      logisticsAttentionClaimKey({
        kind: 'stuck_in_van',
        severity: 'warn',
        ...baseOrder,
      }),
    ).toBe('logistics:stuck_in_van:o1:pickup:d1');
    // Yetkazishda xuddi shu buyurtma yana tiqilsa — yangi xabar.
    expect(
      logisticsAttentionClaimKey({ kind: 'stuck_in_van', severity: 'warn', ...baseOrder, phase: 'delivery' }),
    ).toBe('logistics:stuck_in_van:o1:delivery:d1');
    // Haydovchi holati kuniga bitta — ertasi kuni yana yuboriladi.
    const lost = { kind: 'signal_lost' as const, severity: 'warn' as const, driverId: 'd1', minutes: 20 };
    expect(logisticsAttentionClaimKey(lost, new Date('2026-10-29T06:00:00Z'))).toBe(
      'logistics:signal_lost:d1:2026-10-29',
    );
    expect(logisticsAttentionClaimKey(lost, new Date('2026-10-30T06:00:00Z'))).toBe(
      'logistics:signal_lost:d1:2026-10-30',
    );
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

  it('to‘xtashdan qaytmadi: matn o‘zbekcha, ilovaga KODLAR (o‘z tilida chizadi)', () => {
    const n = buildLogisticsAttentionNotification({
      kind: 'pause_overrun',
      severity: 'warn',
      driverId: 'd1',
      driverName: 'Bekzod',
      minutes: 40,
      plannedMinutes: 15,
      pauseReason: 'fuel',
    })!;
    expect(n.type).toBe('logistics_pause_overrun');
    expect(NOTIFICATION_MESSAGE_KEYS).toContain(n.type);
    expect(topicForType(n.type)).toBe('logistics');
    expect(watchLevelForType(n.type)).toBe('problem');
    expect(n.title).toBe('Bekzod to‘xtashdan qaytmadi');
    expect(n.body).toBe('Sabab: Yoqilg‘i · 15 daqiqa edi, 40 daqiqa o‘tdi');
    expect(n.data).toMatchObject({ pauseReason: 'fuel', plannedMinutes: 15, elapsedMinutes: 40 });
    // Har to'xtashga bitta xabar — keyingi to'xtash yangi kalit.
    const key = (at: string) =>
      logisticsAttentionClaimKey({ kind: 'pause_overrun', severity: 'warn', driverId: 'd1', pauseStartedAt: at });
    expect(key('2026-10-29T09:00:00.000Z')).not.toBe(key('2026-10-29T13:00:00.000Z'));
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
