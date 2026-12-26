import { batchStaffNotifications } from './reminder-batch';
import type { RoutedNotification } from './notification.types';
import { sharedForOperator } from './operator-tab';

const n = (
  type: string,
  over: Partial<RoutedNotification> = {},
): RoutedNotification => ({
  recipientId: 'op',
  category: 'task' as never,
  type,
  title: 't',
  ...over,
});
const order = { watch: true, data: { orderId: 'o1' } };

describe('operator qo‘ng‘iroqchasi: «Menga tegishli» yoki «Umumiy»', () => {
  it('ishni o‘zi qiladigan xabar — menga tegishli', () => {
    expect(sharedForOperator(n('order_request_late'), null)).toBe(false);
    expect(sharedForOperator(n('bot_order_request'), null)).toBe(false);
  });

  it('o‘zi ochgan buyurtmadagi muammo — menga tegishli, boshqanikida — umumiy', () => {
    const lost = n('order_item_lost', order);
    expect(sharedForOperator(lost, 'me')).toBe(false);
    expect(sharedForOperator(lost, 'other')).toBe(true);
    // Rahbar yoki bot ochgan: hech kim o'ziniki demasa, muammo egasiz qolardi.
    expect(sharedForOperator(lost, 'none')).toBe(false);
  });

  it('oddiy jarayon va umumiy holat — o‘ziniki bo‘lsa ham umumiy', () => {
    expect(sharedForOperator(n('item_washed', order), 'me')).toBe(true);
    expect(sharedForOperator(n('promise_deadline_overdue', order), 'me')).toBe(
      true,
    );
    expect(
      sharedForOperator(n('logistics_driver_shortage', { shared: true }), null),
    ).toBe(true);
  });

  it('yig‘ma ro‘yxatda operatorning o‘zinikilari sanaladi, takror kaliti saqlanadi', () => {
    const row = (num: number, openedById: string) =>
      n('promise_deadline_overdue', {
        watch: true,
        repeatKey: 'promise_overdue',
        data: { msg: 'promise_overdue', orderNumber: num, openedById },
      });
    const [batch] = batchStaffNotifications([
      row(9, 'op'),
      row(10, 'other'),
      row(12, 'op'),
    ]);
    expect(batch.repeatKey).toBe('promise_overdue');
    expect(batch.data).toMatchObject({
      count: 3,
      ownCount: 2,
      ownOrders: '№ 9, 12',
    });
  });
});
