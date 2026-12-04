import { TelegramWebhookController } from './telegram-webhook.controller';

/**
 * Arxivlangan / bekor qilingan korxonaning mijoz boti jim: yangilanish
 * ishlanmaydi, lekin Telegram qayta yubormasligi uchun 200 qaytadi.
 */
describe('Korxona mijoz boti webhook — obuna', () => {
  const company = {
    id: 'co',
    telegramBotToken: 't',
    telegramBotUsername: 'toza_bot',
    telegramWebhookSecret: 's',
  };
  const make = (serve: boolean) => {
    const handled: unknown[] = [];
    const ctrl = new TelegramWebhookController(
      { handleUpdate: async (u: unknown) => void handled.push(u) } as never,
      {} as never,
      { findOne: async () => company } as never,
      { customerChannels: async () => ({ serve, newWork: serve }) } as never,
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined } as never,
  );
    return { ctrl, handled };
  };

  it('yopiq korxona — 200, yangilanish ishlanmaydi', async () => {
    const { ctrl, handled } = make(false);
    expect(
      await ctrl.companyWebhook('co', { update_id: 1 } as never, 's'),
    ).toEqual({ ok: true });
    await new Promise((r) => setImmediate(r));
    expect(handled).toHaveLength(0);
  });

  it('ochiq korxona — yangilanish botga boradi', async () => {
    const { ctrl, handled } = make(true);
    await ctrl.companyWebhook('co', { update_id: 1 } as never, 's');
    await new Promise((r) => setImmediate(r));
    expect(handled).toHaveLength(1);
  });
});
