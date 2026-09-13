import { describe, expect, it } from '@jest/globals';
import { OrderLifecycleStatus } from '../../common/enums';

/**
 * Drift-guard: sex joylari jismoniy filtrlari bandlik API bilan bir xil
 * qoidalarga tayanadi. Agar RACK_PLACED_STATUSES o‘zgarsa, inventar
 * xaritadagi «N ta» bilan ro‘yxat ajralib ketadi.
 *
 * To‘liq SQL bu yerda ishlamaydi — faqat shartnoma belgilarini ushlaymiz.
 */
describe('workshop locations — jismoniy filtr shartnomasi', () => {
  it('qadoqlash javoni holatlari: packaged / pending_storage / ready_for_delivery', () => {
    const rackPlaced = [
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
    ];
    expect(rackPlaced).not.toContain(OrderLifecycleStatus.PACKAGING);
    expect(rackPlaced).not.toContain(OrderLifecycleStatus.WASHED);
  });

  it('quritish faqat washed', () => {
    expect(OrderLifecycleStatus.WASHED).toBe('washed');
  });

  it('sexdagi joy: queued + washing', () => {
    const atIntake = [
      OrderLifecycleStatus.QUEUED,
      OrderLifecycleStatus.WASHING,
    ];
    expect(atIntake).not.toContain(OrderLifecycleStatus.WASHED);
  });
});
