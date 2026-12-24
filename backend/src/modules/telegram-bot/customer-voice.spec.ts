import { TelegramCustomerBotService } from './telegram-customer-bot.service';
import { telegramBotAls } from './telegram-bot-context';
import type { TgMessage } from './telegram.types';

/** Mijoz ovozi: eshitilsa — oddiy savol, bo'lmasa — eski «odam kerak» yo'li. */
function setup(
  voiced: { heard: string } | { miss: string },
  operator = false,
  seen: string | null = null,
  message: Record<string, unknown> = { voice: { file_id: 'f', duration: 4 } },
) {
  const sent: string[] = [];
  const chat = {
    inbound: jest.fn(() =>
      Promise.resolve({
        requestId: operator ? 'r1' : null,
        operatorHandles: operator,
      }),
    ),
    notifyOperator: jest.fn(() => Promise.resolve(true)),
    operatorWroteRecently: () => Promise.resolve(false),
    ensureLead: jest.fn(() => Promise.resolve('r1')),
    handOff: jest.fn(() => Promise.resolve(true)),
    outboundAi: () => Promise.resolve('m'),
    clearAiFailure: () => Promise.resolve(),
  };
  const ai = {
    lookPhoto: jest.fn(() => Promise.resolve(seen)),
    hearVoice: jest.fn(() => Promise.resolve(voiced)),
    reply: jest.fn((input: { text: string }) =>
      Promise.resolve({
        html: `javob: ${input.text}`,
        intent: 'answer',
        existingCustomer: true,
        question: input.text,
        buttons: [],
        order: null,
        estimate: null,
        readAt: new Date(),
      }),
    ),
  };
  const flow = {
    confirmByText: jest.fn(() => Promise.resolve(true)),
    handleMessage: jest.fn(() => Promise.resolve(false)),
  };
  const service = Object.assign(
    Object.create(TelegramCustomerBotService.prototype) as Record<
      string,
      unknown
    >,
    {
      api: {
        sendMessage: (_c: string, text: string) => {
          sent.push(text);
          return Promise.resolve(true);
        },
      },
      sessions: {
        // Tasdiq kartasi ochiq — eng xavfli holat.
        get: () => Promise.resolve({ state: 'ord_confirm', payload: {} }),
      },
      chat,
      ai,
      flow,
      aiBusy: new Set(),
      aiAgain: new Set(),
      findLinked: () => Promise.resolve(null),
      keyboardFor: () => Promise.resolve({}),
    },
  ) as unknown as TelegramCustomerBotService;
  const say = () =>
    telegramBotAls.run({ companyId: 'c1', token: 't' } as never, () =>
      service.handleMessage({
        message_id: 1,
        chat: { id: 5, type: 'private' },
        ...message,
      } as TgMessage),
    );
  return { say, sent, chat, ai, flow };
}

describe('mijoz botiga ovozli xabar', () => {
  it('eshitildi: avval nima eshitilgani, keyin javob; operator shart emas', async () => {
    const t = setup({ heard: '3 ga 4 gilam <qancha>?' });
    await t.say();
    expect(t.chat.inbound).toHaveBeenCalledWith(
      expect.objectContaining({ text: '🎤 3 ga 4 gilam <qancha>?' }),
    );
    expect(t.sent[0]).toBe(
      '🎤 Siz aytdingiz: <i>«3 ga 4 gilam &lt;qancha&gt;?»</i>',
    );
    expect(t.sent[1]).toMatch(/^javob: 3 ga 4/);
    expect(t.chat.handOff).not.toHaveBeenCalled();
  });

  it('ovozdagi «ha» ochiq kartani YUBORMAYDI', async () => {
    const t = setup({ heard: 'ha' });
    await t.say();
    expect(t.flow.confirmByText).not.toHaveBeenCalled();
    expect(t.ai.reply).toHaveBeenCalled();
  });

  it.each(['off', 'long', 'failed'])(
    'eshitilmadi (%s): murojaat, operator va mijozga sabab',
    async (miss) => {
      const t = setup({ miss });
      await t.say();
      expect(t.ai.reply).not.toHaveBeenCalled();
      expect(t.chat.handOff).toHaveBeenCalled();
      expect(t.sent).toHaveLength(1);
      expect(t.sent[0]).toMatch(
        { off: /tinglay olmaydi/, long: /juda uzun/, failed: /Bu safar/ }[
          miss
        ]!,
      );
    },
  );

  it('suhbat operatorda: u ovoz MATNINI oladi, AI jim', async () => {
    const t = setup({ heard: 'manzil o‘zgardi' }, true);
    await t.say();
    expect(t.chat.notifyOperator).toHaveBeenCalledWith(
      'c1',
      'r1',
      '🎤 manzil o‘zgardi',
    );
    expect(t.ai.reply).not.toHaveBeenCalled();
    expect(t.sent.join()).not.toMatch(/Siz aytdingiz/);
  });
});

describe('mijoz rasmi', () => {
  const photo = { photo: [{ file_id: 'p' }], caption: 'shu qancha?' };

  it('ko‘rilsa — AI javob beradi, rasm yozishmada ochiladi', async () => {
    const t = setup({ miss: 'failed' }, false, 'qizil gilam', photo);
    await t.say();
    expect(t.chat.inbound).toHaveBeenCalledWith(
      expect.objectContaining({
        text: '🖼 Rasmda: «qizil gilam»\nshu qancha?',
        media: expect.objectContaining({ kind: 'photo', fileId: 'p' }),
      }),
    );
    expect(t.ai.reply).toHaveBeenCalled();
    expect(t.chat.handOff).not.toHaveBeenCalled();
  });

  it('ko‘rilmasa — operator yo‘li, rasm baribir saqlanadi', async () => {
    const t = setup({ miss: 'failed' }, false, null, photo);
    await t.say();
    expect(t.ai.reply).not.toHaveBeenCalled();
    expect(t.chat.handOff).toHaveBeenCalled();
    expect(t.chat.inbound).toHaveBeenCalledWith(
      expect.objectContaining({
        media: expect.objectContaining({ fileId: 'p' }),
      }),
    );
  });

  it('rasm tasdiq kartasini bosib yubormaydi', async () => {
    const t = setup({ miss: 'failed' }, false, 'to‘lov cheki', photo);
    await t.say();
    expect(t.flow.confirmByText).not.toHaveBeenCalled();
  });
});
