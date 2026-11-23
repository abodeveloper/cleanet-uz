import { readFileSync } from 'fs';
import { join } from 'path';
import { followUpReminderNotification } from './notification-scheduler.service';

describe("sifat qo'ng'irog'i eslatmasi — bir tikda bitta xabar", () => {
  const f = (n: number) =>
    ({
      customerId: `c${n}`,
      orderId: `o${n}`,
      customer: { fullName: `Mijoz ${n}` },
      order: { orderNumber: n },
    }) as never;

  it('bitta — ismi va buyurtma raqami bilan', () => {
    const msg = followUpReminderNotification('u1', [f(1)], true);
    expect(msg.data?.msg).toBe('quality_call_reminder');
    expect(msg.body).toBe('Mijoz: Mijoz 1 · Buyurtma: № 1');
  });

  it('bir nechta — BITTA xabar: son va ismlar ro‘yxati', () => {
    const msg = followUpReminderNotification('u1', [f(1), f(2)], true);
    expect(msg.data?.msg).toBe('quality_call_reminders');
    expect(msg.data?.count).toBe(2);
    expect(msg.data?.people).toEqual([{ name: 'Mijoz 1' }, { name: 'Mijoz 2' }]);
    expect(msg.title).toContain('2 ta');
  });

  it('scheduler qo‘ng‘iroqlarni qabul qiluvchi bo‘yicha yig‘adi (har biriga alohida deliver yo‘q)', () => {
    const src = readFileSync(join(__dirname, 'notification-scheduler.service.ts'), 'utf8');
    const body = src.slice(
      src.indexOf('private async followUpReminders'),
      src.indexOf('// ===== Quritish tugadi'),
    );
    expect(body).toContain('followUpReminderNotification(');
    expect(body.match(/notifications\.deliver\(/g)).toHaveLength(1);
    expect(body.indexOf('notifications.deliver(')).toBeGreaterThan(body.indexOf('for (const group of groups.values())'));
  });
});
