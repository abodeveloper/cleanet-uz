import { BadRequestException } from '@nestjs/common';
import { TenantContext } from '../../common/context/tenant.context';
import type { User } from '../../entities/user.entity';
import { TelegramAiChatService } from './telegram-ai-chat.service';

/**
 * Xodim boti — AI amallari (2026-12-22): korxona konteksti, obuna qulfi,
 * summa to'liq ko'rinishi va eski xabar tugmasi yangi amalni bosmasligi.
 */
describe('Telegram AI suhbati', () => {
  const staff = {
    id: 'u1',
    companyId: 'c1',
    role: 'company_admin',
    fullName: 'Rahbar',
  } as User;
  const expense = (amount: number) => ({
    token: `t${amount}`,
    type: 'record_expense',
    expiresAt: '',
    params: {
      jti: 'j',
      amount,
      category: 'fuel',
      note: 'benzin <A-95>',
      pocket: false,
      holds: true,
    },
  });
  const sent: Array<{ text: string; opts: Record<string, never> }> = [];
  let session: { state: string; payload: never } | null;
  let mode: string;
  const assistant = { ask: jest.fn(), transcribe: jest.fn() };
  const actions = { confirm: jest.fn() };
  const chat = new TelegramAiChatService(
    {
      sendMessage: (_: string, text: string, opts: never) => {
        sent.push({ text, opts });
        return Promise.resolve(true);
      },
    } as never,
    {
      get: () => Promise.resolve(session),
      set: (_: string, state: string, payload: never) => {
        session = { state, payload };
        return Promise.resolve(session);
      },
    } as never,
    assistant as never,
    actions as never,
    { getSnapshot: () => Promise.resolve({ mode }) } as never,
  );
  const buttons = () =>
    (
      sent[sent.length - 1].opts as unknown as {
        replyMarkup: {
          inline_keyboard: Array<Array<{ callback_data: string }>>;
        };
      }
    ).replyMarkup.inline_keyboard.map((r) => r[0].callback_data);

  beforeEach(() => {
    jest.clearAllMocks();
    sent.length = 0;
    session = null;
    mode = 'full';
  });

  it('summa xabarda to‘liq, tasdiq korxona kontekstida, natija aniq', async () => {
    assistant.ask.mockResolvedValue({
      answer: 'Kartani tekshiring',
      actions: [expense(85_000)],
    });
    await chat.chat('1', '85 000 benzinga ketdi', staff);
    expect(sent[0].text).toContain('85 000 so‘m');
    expect(sent[0].text).not.toContain('AYNAN');
    // «<A-95>» HTML rejimida xabarni yo'q qilardi.
    expect((sent[0].opts as { parseMode?: unknown }).parseMode).toBeNull();

    let company: string | null | undefined;
    actions.confirm.mockImplementation(() => {
      company = TenantContext.getStore()?.companyId;
      return Promise.resolve({
        ok: true,
        type: 'record_expense',
        amount: 85_000,
        status: 'approved',
      });
    });
    const [confirm] = buttons();
    await chat.callback('1', confirm, staff);
    expect(company).toBe('c1');
    expect(sent[1].text).toContain('Chiqim yozildi: 85 000 so‘m');
    // Ikkinchi bosish — bajarilgan tugma o'lik.
    await chat.callback('1', confirm, staff);
    expect(actions.confirm).toHaveBeenCalledTimes(1);
  });

  it('eski xabar tugmasi yangi amalni bajarmaydi', async () => {
    assistant.ask.mockResolvedValue({ answer: 'x', actions: [expense(1_000)] });
    await chat.chat('1', 'birinchi', staff);
    const [old] = buttons();
    assistant.ask.mockResolvedValue({
      answer: 'x',
      actions: [expense(9_000_000)],
    });
    await chat.chat('1', 'ikkinchi', staff);
    await chat.callback('1', old, staff);
    await chat.callback('1', 'aiact:c:0', staff);
    expect(actions.confirm).not.toHaveBeenCalled();
    expect(sent[sent.length - 1].text).toContain('eskirgan');
  });

  it('suhbat davom etadi: oldingi savol-javob AI ga boradi', async () => {
    assistant.ask.mockResolvedValue({ answer: 'Kimga?', actions: [] });
    await chat.chat('1', 'yangi buyurtma och', staff);
    await chat.chat('1', '901234567', staff);
    expect(assistant.ask.mock.calls[1][0].history).toEqual([
      { role: 'user', text: 'yangi buyurtma och' },
      { role: 'assistant', text: 'Kimga?' },
    ]);
  });

  it('tugma natijasi keyingi savolda AI ga boradi: bajarildi yoki bekor', async () => {
    const lastCards = async () => {
      assistant.ask.mockResolvedValue({ answer: 'javob', actions: [] });
      await chat.chat('1', 'yaratildimi?', staff);
      const { history } = assistant.ask.mock.calls.at(-1)![0] as {
        history: Array<{ cards?: Array<{ state: string; text?: string }> }>;
      };
      return history.at(-1)!.cards;
    };
    assistant.ask.mockResolvedValue({ answer: 'x', actions: [expense(1_000)] });
    await chat.chat('1', 'a', staff);
    actions.confirm.mockResolvedValue({
      ok: true,
      type: 'record_expense',
      amount: 1_000,
      status: 'approved',
    });
    await chat.callback('1', buttons()[0], staff);
    expect(await lastCards()).toEqual([
      { state: 'done', text: expect.stringContaining('Chiqim yozildi') },
    ]);

    session = null;
    assistant.ask.mockResolvedValue({ answer: 'x', actions: [expense(2_000)] });
    await chat.chat('1', 'b', staff);
    expect(await lastCards()).toEqual([
      expect.objectContaining({ state: 'pending', type: 'record_expense' }),
    ]);

    session = null;
    assistant.ask.mockResolvedValue({ answer: 'x', actions: [expense(3_000)] });
    await chat.chat('1', 'c', staff);
    await chat.callback('1', buttons().at(-1)!, staff);
    expect(await lastCards()).toEqual([{ state: 'cancelled' }]);
  });

  it('xato: sababi aytiladi, tugma qoladi; obuna tugagan — bajarilmaydi', async () => {
    assistant.ask.mockResolvedValue({ answer: 'x', actions: [expense(1_000)] });
    await chat.chat('1', 'a', staff);
    const [confirm] = buttons();
    actions.confirm.mockRejectedValueOnce(
      new BadRequestException('Kun yopilgan'),
    );
    await chat.callback('1', confirm, staff);
    expect(sent[1].text).toContain('Kun yopilgan');
    mode = 'read_only';
    await chat.callback('1', confirm, staff);
    expect(sent[2].text).toContain('obunasi tugagan');
    expect(actions.confirm).toHaveBeenCalledTimes(1);
  });
});
