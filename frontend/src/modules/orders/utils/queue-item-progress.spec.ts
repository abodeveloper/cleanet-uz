import { describe, expect, it } from 'vitest';
import {
  resolveQueueLaborSide,
  resolveQueueOrderProgressView,
  type OrderItemStageProgress,
} from './queue-item-progress';

describe('queue-item-progress', () => {
  it('bitta buyumda ko‘rinish yo‘q', () => {
    expect(
      resolveQueueOrderProgressView(
        { total: 1, washing: 1, washed: 0, packaging: 0, packaged: 0 },
        'wash',
      ),
    ).toBeNull();
  });

  it('yuvilayotganni alohida ko‘rsatadi — «yana 3» deb yutib yubormaydi', () => {
    const progress: OrderItemStageProgress = {
      total: 3,
      washing: 1,
      washed: 0,
      packaging: 0,
      packaged: 0,
    };
    expect(resolveQueueOrderProgressView(progress, 'wash')).toEqual({
      side: 'wash',
      total: 3,
      done: 0,
      active: 1,
      waiting: 2,
      ready: 0,
      upstream: 0,
      doneRatio: 0,
      progressedRatio: 1 / 3,
    });
  });

  it('qadoqlashda tayyor va yuvilmagan ajratiladi', () => {
    // 1 packaging, 1 washed, 1 washing → washed cum = 2
    const progress: OrderItemStageProgress = {
      total: 3,
      washing: 1,
      washed: 2,
      packaging: 1,
      packaged: 0,
    };
    expect(resolveQueueOrderProgressView(progress, 'pack')).toEqual({
      side: 'pack',
      total: 3,
      done: 0,
      active: 1,
      waiting: 2,
      ready: 1, // washed − packaging − packaged
      upstream: 1, // hali yuvilmagan
      doneRatio: 0,
      progressedRatio: 1 / 3,
    });
  });

  it('qadoqlash: faqat packaging + sex (tayyor yo‘q)', () => {
    // 1 packaging, 1 washing, 1 queued → washed cum = 1
    const progress: OrderItemStageProgress = {
      total: 3,
      washing: 1,
      washed: 1,
      packaging: 1,
      packaged: 0,
    };
    expect(resolveQueueOrderProgressView(progress, 'pack')).toEqual({
      side: 'pack',
      total: 3,
      done: 0,
      active: 1,
      waiting: 2,
      ready: 0,
      upstream: 2,
      doneRatio: 0,
      progressedRatio: 1 / 3,
    });
  });

  it('laborRole holatdan ustun', () => {
    expect(resolveQueueLaborSide('packaging', 'washer')).toBe('wash');
    expect(resolveQueueLaborSide('queued', 'packager')).toBe('pack');
    expect(resolveQueueLaborSide('queued')).toBe('wash');
    expect(resolveQueueLaborSide('washed')).toBe('pack');
  });
});
