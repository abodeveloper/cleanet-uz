import {
  TraccarCommandClient,
  TraccarCommandError,
} from './traccar-command.client';

describe('Traccar buyrug‘i', () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    process.env.TRACCAR_API_TOKEN = 'tok';
    process.env.TRACCAR_API_URL = 'http://traccar:8082';
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.TRACCAR_API_TOKEN;
    delete process.env.TRACCAR_API_URL;
  });

  it('qurilmani HAMMA qurilmalar ichidan qidiradi (all=true) va buyruq yuboradi', async () => {
    const calls: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      calls.push(url);
      if (url.includes('/api/devices'))
        return new Response(
          JSON.stringify([
            { id: 3, uniqueId: '111' },
            { id: 7, uniqueId: '9210237294' },
          ]),
          { status: 200 },
        );
      return new Response('', { status: 200 });
    }) as unknown as typeof fetch;
    await new TraccarCommandClient().send('9210237294', 'engineStop');
    // `uniqueId` filtri bilan Traccar `all` ni e'tiborsiz qoldiradi — filtrsiz olinadi.
    expect(calls[0]).toMatch(/\/api\/devices\?all=true$/);
    expect(calls[1]).toContain('/api/commands/send');
  });

  it('Traccar qurilmani bilmasa — unknownDevice', async () => {
    global.fetch = jest.fn(
      async () => new Response('[]', { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(
      new TraccarCommandClient().send('1', 'engineStop'),
    ).rejects.toMatchObject(new TraccarCommandError('unknownDevice'));
  });
});
