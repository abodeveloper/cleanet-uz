import { callbackReminderNotification } from './order-requests.service';

describe("qayta qo'ng'iroq eslatmasi — bitta xabarga yig'iladi", () => {
  const r = (n: number) => ({
    id: `r${n}`,
    customerName: `Mijoz ${n}`,
    customerPhone: `+99890000000${n}`,
  });

  it('bitta murojaat — ism va telefon, o‘sha murojaat ochiladi', () => {
    const msg = callbackReminderNotification('u1', [r(1)]);
    expect(msg.data?.msg).toBe('order_request_callback');
    expect(msg.data?.url).toBe('/order-requests?scope=mine&view=due&id=r1');
    expect(msg.body).toContain('Mijoz: Mijoz 1');
  });

  it('bir nechta — BITTA xabar: son, ismlar ro‘yxati, «Vaqti keldi» ochiladi', () => {
    const msg = callbackReminderNotification('u1', [r(1), r(2), r(3)]);
    expect(msg.data?.msg).toBe('order_request_callbacks');
    expect(msg.data?.count).toBe(3);
    expect(msg.data?.people).toEqual([
      { name: 'Mijoz 1' },
      { name: 'Mijoz 2' },
      { name: 'Mijoz 3' },
    ]);
    expect(msg.data?.url).toBe('/order-requests?scope=mine&view=due');
    expect(msg.title).toContain('3 ta');
  });
});
