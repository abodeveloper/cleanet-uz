import { OrderLifecycleStatus } from '../enums';
import { buildOrderItemStageProgress } from './order-items.util';

describe('buildOrderItemStageProgress', () => {
  it('chiqib ketgan buyumni jami va tayyordan chiqaradi', () => {
    const progress = buildOrderItemStageProgress([
      { itemStatus: OrderLifecycleStatus.QUEUED },
      { itemStatus: OrderLifecycleStatus.WASHED },
      { itemStatus: OrderLifecycleStatus.CANCELLED },
      { itemStatus: OrderLifecycleStatus.LOST },
    ]);
    expect(progress).toEqual({
      total: 2,
      washing: 0,
      washed: 1,
      packaging: 0,
      packaged: 0,
    });
  });

  it('yuvilayotgan va qadoqlanayotgan alohida sanaladi', () => {
    const progress = buildOrderItemStageProgress([
      { itemStatus: OrderLifecycleStatus.QUEUED },
      { itemStatus: OrderLifecycleStatus.WASHING },
      { itemStatus: OrderLifecycleStatus.WASHED },
      { itemStatus: OrderLifecycleStatus.PACKAGING },
      { itemStatus: OrderLifecycleStatus.PACKAGED },
    ]);
    expect(progress).toEqual({
      total: 5,
      washing: 1,
      washed: 3, // washed + packaging + packaged
      packaging: 1,
      packaged: 1,
    });
  });

  it('hozir yuvilayotgan «yuvildi» emas, lekin jarayonda ko‘rinadi', () => {
    const progress = buildOrderItemStageProgress([
      { itemStatus: OrderLifecycleStatus.WASHING },
      { itemStatus: OrderLifecycleStatus.WASHING },
      { itemStatus: OrderLifecycleStatus.QUEUED },
    ]);
    expect(progress).toEqual({
      total: 3,
      washing: 2,
      washed: 0,
      packaging: 0,
      packaged: 0,
    });
  });

  it('bo‘sh ro‘yxat — nol', () => {
    expect(buildOrderItemStageProgress([])).toEqual({
      total: 0,
      washing: 0,
      washed: 0,
      packaging: 0,
      packaged: 0,
    });
    expect(buildOrderItemStageProgress(null)).toEqual({
      total: 0,
      washing: 0,
      washed: 0,
      packaging: 0,
      packaged: 0,
    });
  });
});
