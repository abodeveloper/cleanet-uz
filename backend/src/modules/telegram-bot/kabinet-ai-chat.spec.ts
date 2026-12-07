import { KabinetAiChatService } from './kabinet-ai-chat.service';

/** Suhbat qayta ochilganda oxirgi AI javobining tugmalari tiklanadi (2026-12-08). */
describe('KabinetAiChatService.status — oxirgi javob tugmalari', () => {
  const extra = { actions: ['order'], order: null, estimate: null };
  const make = (rows: unknown[]) =>
    new KabinetAiChatService(
      { find: () => Promise.resolve([...rows].reverse()) } as never,
      {} as never,
      {} as never,
      { aiChatOn: () => Promise.resolve(true) } as never,
    );
  const row = (
    id: string,
    dir: 'in' | 'out',
    ago: number,
    e: unknown = null,
  ) => ({
    id,
    direction: dir,
    text: id,
    sentAt: new Date(Date.now() - ago),
    byAi: dir === 'out',
    extra: e,
  });

  it('oxirgi xabar — yangi AI javobi: tugmalar qaytadi', async () => {
    const out = await make([
      row('q', 'in', 60_000),
      row('a', 'out', 50_000, extra),
    ]).status('c', 'u');
    expect(out.messages.map((m) => m.extra ?? null)).toEqual([null, extra]);
  });

  it('javobdan keyin mijoz yozgan yoki javob eski — tugma yo‘q', async () => {
    const after = await make([
      row('a', 'out', 50_000, extra),
      row('q', 'in', 10_000),
    ]).status('c', 'u');
    expect(after.messages.some((m) => m.extra)).toBe(false);
    const old = await make([row('a', 'out', 2 * 86_400_000, extra)]).status(
      'c',
      'u',
    );
    expect(old.messages[0].extra).toBeUndefined();
  });
});
