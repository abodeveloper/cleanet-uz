import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { StaffToCustomerService } from './staff-to-customer.service';

function setup(over: {
  own?: string[];
  chat?: string | null;
  sent?: boolean;
  locale?: string;
}) {
  const sendMessage = jest.fn(
    (_chat: string, _text: string, _o: { token?: string }) =>
      Promise.resolve(over.sent ?? true),
  );
  const save = jest.fn((row: Record<string, unknown>) => Promise.resolve(row));
  const service = new StaffToCustomerService(
    { sendMessage } as never,
    { storedLocale: () => Promise.resolve(over.locale ?? null) } as never,
    {
      findOne: () =>
        Promise.resolve({
          id: 'c',
          telegramBotToken: ' tok ',
          telegramBotUsername: 'bot',
        }),
    } as never,
    {
      findOne: () =>
        Promise.resolve({
          id: 'm1',
          fullName: 'Kamola',
          telegramChatId: over.chat === undefined ? '77' : over.chat,
        }),
    } as never,
    {
      find: () =>
        Promise.resolve((over.own ?? []).map((customerId) => ({ customerId }))),
      findOne: () => Promise.resolve({ id: 'o1', orderNumber: 6 }),
    } as never,
    { findOne: () => Promise.resolve({ fullName: 'Bekzod <b>' }) } as never,
    { create: (x: unknown) => x, save } as never,
  );
  const send = (role: UserRole) =>
    service.send({ customerId: 'm1', orderId: 'o1', text: '10 <i> daqiqa' }, {
      userId: 'u1',
      companyId: 'c',
      role,
    } as AuthUser);
  return { send, sendMessage, save };
}

describe('xodimdan mijozga bir gap', () => {
  it('kim yozgani ko‘rinadi, matn HTML emas, yozishmada murojaatsiz saqlanadi', async () => {
    const t = setup({ own: ['m1'] });
    expect(await t.send(UserRole.DRIVER)).toBe('Kamola');
    const [chat, html, opts] = t.sendMessage.mock.calls[0];
    expect(chat).toBe('77');
    expect(opts.token).toBe('tok');
    expect(html).toMatch(/Haydovchi/);
    expect(html).toContain('Bekzod &lt;b&gt;');
    expect(html).toContain('10 &lt;i&gt; daqiqa');
    expect(html).toContain('№ 6');
    expect(t.save).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'out',
        sentById: 'u1',
        requestId: null,
        text: '10 <i> daqiqa',
      }),
    );
  });
  it('ruscha mijozga sarlavha ruscha', async () => {
    const t = setup({ locale: 'ru' });
    await t.send(UserRole.OPERATOR);
    expect(t.sendMessage.mock.calls[0][1]).toMatch(
      /Сообщение для вас[\s\S]*Оператор/,
    );
  });
  it('haydovchi: buyurtma boshqaga o‘tgan bo‘lsa yuborilmaydi', async () => {
    const t = setup({ own: ['boshqa'] });
    await expect(t.send(UserRole.DRIVER)).rejects.toThrow(/sizda emas/);
    expect(t.sendMessage).not.toHaveBeenCalled();
  });
  it('bot ulanmagan yoki to‘xtatilgan — aytiladi, yozishmaga yozilmaydi', async () => {
    await expect(setup({ chat: null }).send(UserRole.OPERATOR)).rejects.toThrow(
      /ulanmagan/,
    );
    const t = setup({ sent: false });
    await expect(t.send(UserRole.OPERATOR)).rejects.toThrow(/to‘xtatgan/);
    expect(t.save).not.toHaveBeenCalled();
  });
});
