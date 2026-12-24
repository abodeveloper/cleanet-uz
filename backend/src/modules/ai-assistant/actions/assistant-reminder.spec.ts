import { readFileSync } from 'fs';
import { join } from 'path';
import { tashkentWhen } from './assistant-actions';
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
      {} as never,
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
      title: 'Eslatma: Sardorga qo‘ng‘iroq',
      body: 'Buyurtma №\u00a02 · Siz qo‘ygan eslatma',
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

describe('eslatma vaqti — Toshkentda, tayyor matn', () => {
  const now = new Date('2026-11-15T07:17:00Z'); // Toshkent 12:17
  it('UTC emas, Toshkent soati; bugun / ertaga / sana', () => {
    expect(tashkentWhen('2026-11-15T07:19:00Z', now)).toBe('bugun 12:19');
    expect(tashkentWhen('2026-11-16T04:00:00Z', now)).toBe('ertaga 09:00');
    expect(tashkentWhen('2026-11-20T10:00:00Z', now)).toBe('20-noyabr 15:00');
    // Toshkentda yarim tundan keyin — ertangi kun (UTC hali bugun).
    expect(tashkentWhen('2026-11-15T19:30:00Z', now)).toBe('ertaga 00:30');
  });

  it('«Bajarish» endpointi hamma xodim rolida ochiq (rol servisda)', () => {
    const src = readFileSync(
      join(__dirname, '..', 'ai-assistant.controller.ts'),
      'utf8',
    );
    const block = src.slice(src.indexOf("@Post('actions/confirm')"));
    expect(block.slice(0, 400)).toContain('@Roles(...ASSISTANT_ROLES)');
  });
});
