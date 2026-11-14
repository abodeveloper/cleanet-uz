import { AssistantReminderService } from './assistant-reminder.service';

describe('shaxsiy eslatma', () => {
  const row = {
    id: 'r1',
    company_id: 'c1',
    user_id: 'u1',
    text: 'Sardorga qo‘ng‘iroq',
    order_id: 'o1',
    order_number: 2,
  };
  const make = (result: unknown) => {
    const db = { query: jest.fn().mockResolvedValue(result) };
    const notifications = { deliver: jest.fn() };
    const svc = new AssistantReminderService(
      db as never,
      {} as never,
      notifications as never,
    );
    return { svc, notifications };
  };

  it('Postgres `UPDATE … RETURNING` natijasi [qatorlar, soni] — har qatorga bitta xabar', async () => {
    const { svc, notifications } = make([[row], 1]);
    await svc.sendDue();
    expect(notifications.deliver).toHaveBeenCalledTimes(1);
    const [companyId, routed] = notifications.deliver.mock.calls[0];
    expect(companyId).toBe('c1');
    expect(routed[0]).toMatchObject({
      recipientId: 'u1',
      type: 'assistant_reminder',
      body: 'Sardorga qo‘ng‘iroq · Buyurtma #2',
      data: {
        msg: 'assistant_reminder',
        text: 'Sardorga qo‘ng‘iroq',
        url: '/orders/o1',
      },
    });
  });

  it('vaqti kelgan eslatma yo‘q — xabar ham yo‘q', async () => {
    const { svc, notifications } = make([[], 0]);
    await svc.sendDue();
    expect(notifications.deliver).not.toHaveBeenCalled();
  });

  it('SQL egallash atomar: faqat yuborilmagan va FOR UPDATE SKIP LOCKED', async () => {
    const { svc } = make([[], 0]);
    await svc.sendDue();
    const sql = (svc as unknown as { db: { query: jest.Mock } }).db.query.mock
      .calls[0][0] as string;
    expect(sql).toContain('sent_at IS NULL');
    expect(sql).toContain('FOR UPDATE SKIP LOCKED');
  });
});
