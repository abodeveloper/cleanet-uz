import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { AiAssistantService } from './ai-assistant.service';
import type { AssistantToolResult } from './tools/assistant-tool.types';

/**
 * Oqim zanjiri soxta model bilan: ekrandagi blok javob tugaganda BOSHQASIGA
 * almashmasin (grafik qayta chizilib, matn sakrardi — egasi, 2026-12-23).
 */
const BLOCK = `root = Stack([c])
c = BarChart(["20.12", "21.12"], [Series("Tushum", [300, 500])])`;
const HEAD = 'Tushum 12.5% oshdi.';
const ANSWER = `${HEAD}\n\n\`\`\`openui\n${BLOCK}\n\`\`\`\n\n- Sabab: dam olish kuni.\n\n[[savollar]]\n- Kim ko‘p ishladi?`;
const RESULT = {
  name: 'kpi_trend',
  ok: true,
  data: '20.12 — 300; 21.12 — 500; 12.5%',
} as unknown as AssistantToolResult;

type Event = [string, unknown];

function setup(answer: string) {
  const step = jest.fn(
    (
      replies: unknown,
      opts: { onText?: (d: string) => void },
    ): Promise<{ text: string; calls: unknown[]; model: string }> => {
      if (!replies) {
        // Kirish so'zi — tool chaqirilgach bekor bo'ladi (`reset`).
        opts.onText?.('Hozir qarayman. ');
        return Promise.resolve({
          text: 'Hozir qarayman. ',
          calls: [{ id: '1', name: 'kpi_trend', args: {} }],
          model: 'soxta',
        });
      }
      for (let i = 0; i < answer.length; i += 9) {
        opts.onText?.(answer.slice(i, i + 9));
      }
      return Promise.resolve({ text: answer, calls: [], model: 'soxta' });
    },
  );
  const cache = new Map<string, unknown>();
  const service = new AiAssistantService(
    {} as never,
    {
      resolveLlmConfig: () =>
        Promise.resolve({ provider: 'gemini', model: 'soxta', embed: null }),
    } as never,
    {} as never,
    {} as never,
    { openToolSession: () => ({ step }) } as never,
    {
      select: () => Promise.resolve({ sections: [], mode: 'lexical' }),
    } as never,
    { select: () => Promise.resolve([]) } as never,
    { logAsk: () => Promise.resolve('log') } as never,
    {
      seedCalls: () => [],
      sanitizeCall: (name: string, args: unknown) => ({ name, args }),
    } as never,
    {
      proposeExplicit: () => Promise.resolve(null),
      officeCard: () => Promise.resolve(null),
    } as never,
    {
      executeEach: () => Promise.resolve([RESULT]),
      formatResultsForPrompt: (r: Array<{ data: string }>) =>
        r.map((x) => x.data).join('\n'),
    } as never,
    {
      buildKey: () => 'k',
      get: (k: string) => cache.get(k) ?? null,
      set: (k: string, v: unknown) => cache.set(k, v),
    } as never,
    {
      assertWithinLimits: () => Promise.resolve(),
      record: () => Promise.resolve(0),
      recordSide: () => Promise.resolve(0),
    } as never,
    {} as never,
    { answer: () => Promise.resolve(null) } as never,
  );
  return service;
}

const user = {
  userId: 'u',
  companyId: 'c',
  role: UserRole.COMPANY_ADMIN,
} as unknown as AuthUser;

async function ask(answer: string, richUi = true) {
  const events: Event[] = [];
  const result = await setup(answer).ask(
    { message: 'tushum qancha?', richUi },
    user,
    undefined,
    {
      onText: (d) => events.push(['delta', d]),
      onReset: () => events.push(['reset', null]),
      onUi: (ui) => events.push(['ui', ui]),
    },
  );
  return {
    events,
    result: result as { answer: string; ui?: string; uiAt?: number },
  };
}

describe('javob oqimi: vizual blok', () => {
  it('blok matn davomidan OLDIN keladi va yakuniysi bilan bir xil', async () => {
    const { events, result } = await ask(ANSWER);
    const kinds = events.map(([k]) => k);
    expect(kinds.filter((k) => k === 'ui')).toHaveLength(1);
    expect(kinds.indexOf('reset')).toBeLessThan(kinds.indexOf('ui'));
    expect(kinds.lastIndexOf('delta')).toBeGreaterThan(kinds.indexOf('ui'));

    const early = events.find(([k]) => k === 'ui')?.[1];
    expect(early).toContain('BarChart(');
    expect(result.ui).toBe(early);
    // Blok joyi — xulosa gapidan keyin, server gapni tuzatgan bo'lsa ham.
    expect(result.answer.slice(0, result.uiAt)).toBe('Tushum 12,5% oshdi.');
  });

  it('to‘qilgan raqamli blok ekranga chiqmaydi', async () => {
    const { events, result } = await ask(
      ANSWER.replace('300, 500', '301, 999'),
    );
    expect(events.find(([k]) => k === 'ui')).toEqual(['ui', null]);
    expect(result.ui).toBeUndefined();
  });

  it('mobil (richUi yo‘q) — `ui` hodisasi ham yo‘q', async () => {
    const { events } = await ask(ANSWER, false);
    expect(events.some(([k]) => k === 'ui')).toBe(false);
  });
});
