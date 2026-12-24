import { OrderLifecycleStatus } from '../../common/enums';
import type { Order } from '../../entities/order.entity';
import { OrderQueryService } from './order-query.service';

/** «Shu bosqichda necha kun» — bosqich boshlangan paytdan, olib kelingan kundan emas. */
describe('buildAssistantDelayContext — bosqich vaqti', () => {
  const DAY = 86_400_000;
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const run = (status: OrderLifecycleStatus, enteredAt: Date | null) =>
    OrderQueryService.prototype.buildAssistantDelayContext.call(
      {},
      {
        status,
        createdAt: ago(14),
        pickedUpAt: ago(12),
        items: [],
      } as unknown as Order,
      enteredAt,
    ) as ReturnType<OrderQueryService['buildAssistantDelayContext']>;

  it('jurnalda yozuv bor — o‘sha payt', () => {
    expect(run(OrderLifecycleStatus.QUEUED, ago(9)).stageElapsedMinutes).toBe(
      9 * 1440,
    );
  });
  it('yozuv yo‘q — olib kelingan kundan taxmin', () => {
    expect(run(OrderLifecycleStatus.QUEUED, null).stageElapsedMinutes).toBe(
      12 * 1440,
    );
  });
  it('yopilgan buyurtmada bosqich vaqti yo‘q', () => {
    expect(
      run(OrderLifecycleStatus.COMPLETED, ago(1)).stageElapsedMinutes,
    ).toBeNull();
  });
});
