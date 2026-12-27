import { readFileSync } from 'fs';
import { join } from 'path';
import { NotificationCategory } from '../../common/enums';
import { batchStaffNotifications, REMINDER_BATCH_KINDS } from './reminder-batch';
import type { RoutedNotification } from './notification.types';

const n = (recipientId: string, msg: string, num: number, watch = false): RoutedNotification => ({
  recipientId,
  category: NotificationCategory.TASK,
  type: 'promise_deadline_overdue',
  title: `№ ${num}`,
  ...(watch ? { watch: true } : {}),
  data: { msg, orderNumber: num, customerName: `Mijoz ${num}`, url: `/orders/${num}` },
});

describe("vaqtli eslatmalar — bir tekshiruvda bir odamga bitta xabar", () => {
  it('bitta bo‘lsa — xabar o‘zgarmaydi', () => {
    const one = n('u1', 'promise_overdue', 10);
    expect(batchStaffNotifications([one])).toEqual([one]);
  });

  it('bir nechta — bitta: son, ro‘yxat, turi va kuzatuvchi belgisi saqlanadi', () => {
    const out = batchStaffNotifications([
      n('u1', 'promise_overdue', 10, true),
      n('u1', 'promise_overdue', 11, true),
      n('u2', 'promise_overdue', 10),
    ]);
    expect(out).toHaveLength(2);
    const merged = out.find((x) => x.recipientId === 'u1')!;
    expect(merged.type).toBe('promise_deadline_overdue');
    expect(merged.watch).toBe(true);
    expect(merged.data).toMatchObject({
      msg: 'reminder_batch',
      batchKind: 'promise_overdue',
      count: 2,
      people: [{ name: '№ 10, Mijoz 10' }, { name: '№ 11, Mijoz 11' }],
    });
    expect(merged.title).toContain('2 ta');
  });

  it('`_open` / `_watch` varianti bitta turga qo‘shiladi, boshqa tur aralashmaydi', () => {
    const out = batchStaffNotifications([
      n('u1', 'pickup_reminder', 1),
      n('u1', 'pickup_reminder_open', 2),
      n('u1', 'delivery_reminder', 3),
      n('u1', 'something_else', 4),
    ]);
    expect(out).toHaveLength(3);
  });

  it('logistika: `_mine` ham yig‘iladi va o‘z sahifasini ochadi; yuqoriga chiqqani aralashmaydi', () => {
    const own = (num: number) => ({
      ...n('drv', 'logistics_driver_overdue_mine', num),
      data: { msg: 'logistics_driver_overdue_mine', orderNumber: num, customer: `Mijoz ${num}`, url: '/tasks' },
    });
    const [mine] = batchStaffNotifications([own(1), own(2)]);
    expect(mine.data).toMatchObject({
      batchKind: 'logistics_driver_overdue',
      url: '/tasks',
      people: [{ name: '№ 1, Mijoz 1' }, { name: '№ 2, Mijoz 2' }],
    });
    const told = n('boss', 'logistics_driver_overdue', 3, true);
    const out = batchStaffNotifications([
      n('boss', 'logistics_driver_overdue', 1, true),
      n('boss', 'logistics_driver_overdue', 2, true),
      { ...told, data: { ...told.data, toldTo: 'office', toldMinutes: 30 } },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].data?.url).toBe('/operations/logistics');
  });

  it('har tur uchun to‘rt tilda matn bor', () => {
    for (const loc of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = readFileSync(
        join(__dirname, `../../../../frontend/src/i18n/locales/${loc}.ts`),
        'utf8',
      );
      const line = src.split('\n').find((l) => l.startsWith('      batch: { loss_case_overdue'));
      expect(line).toBeDefined();
      for (const k of REMINDER_BATCH_KINDS) expect(line).toContain(`${k}: '`);
    }
  });

  it('scheduler xodim xabarlarini yig‘gich orqali yuboradi', () => {
    const src = readFileSync(join(__dirname, 'notification-scheduler.service.ts'), 'utf8');
    const reminders = src.slice(src.indexOf('private async scanAll'));
    // Bevosita deliver — faqat yig'gich ichida va sifat qo'ng'irog'ida (u o'zi yig'adi).
    expect(reminders.match(/this\.notifications\.deliver\(/g)?.length ?? 0).toBe(1);
  });
});
