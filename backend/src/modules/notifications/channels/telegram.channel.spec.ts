import { TelegramChannel } from './telegram.channel';

/** Boti uzilgan korxona: mijozda eski chat qolgan — xabar Kabinetda baribir tursin. */
it('korxona boti yo‘q — Telegram’ga ketmaydi, «Xabarlar»ga yoziladi', async () => {
  const record = jest.fn().mockResolvedValue(undefined);
  const fetchSpy = jest.spyOn(global, 'fetch');
  const channel = new TelegramChannel(
    {} as never,
    {
      findOne: () => Promise.resolve({ id: 'k', telegramBotToken: null }),
    } as never,
    {} as never,
    { record } as never,
    {} as never,
  );
  const feed = {
    customerId: 'm',
    kind: 'gift',
    title: { uz: 'Sovg‘a', ru: 'Подарок' },
  };
  await channel.send({
    channel: 'telegram',
    topic: 'customer_status',
    to: '777',
    text: 'x',
    companyId: 'k',
    meta: { audience: 'customer', feed },
  } as never);
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(record).toHaveBeenCalledWith('k', feed);
  fetchSpy.mockRestore();
});
