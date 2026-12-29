import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { AiAssistantService } from './ai-assistant.service';
import { emptyBalanceError } from './llm/llm-errors';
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

function setup(
  answer: string,
  spec: {
    fail?: Error;
    card?: unknown;
    sent?: jest.Mock;
    canOpenOrder?: boolean;
    /** Model birinchi qadamda chaqiradigan amal bo'laklari. */
    act?: Array<Record<string, unknown>>;
    prepare?: jest.Mock;
  } = {},
) {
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
          calls: spec.act?.map((args, i) => ({
            id: String(i),
            name: 'prepare_action',
            args,
          })) ?? [{ id: '1', name: 'kpi_trend', args: {} }],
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
    {
      openToolSession: (input: unknown) => {
        spec.sent?.(input);
        return {
          step: spec.fail ? () => Promise.reject(spec.fail) : step,
        };
      },
    } as never,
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
      canOpenOrder: () => Promise.resolve(spec.canOpenOrder ?? true),
      prepareSpec: () =>
        Promise.resolve({
          name: 'prepare_action',
          description: '',
          parameters: { type: 'object', properties: {} },
        }),
      recentDone: () => Promise.resolve([]),
      abilityState: () => Promise.resolve('yes'),
      prepare: spec.prepare,
      propose: () => Promise.resolve({ proposals: [], rejected: [] }),
      withOrder: (message: string) => Promise.resolve(message),
      officeCard: () => Promise.resolve(spec.card ?? null),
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
    {
      of: () =>
        Promise.resolve({
          name: 'Abbos Ibragimov',
          role: 'korxona rahbari',
          company: 'Chisto',
          memories: [],
        }),
    } as never,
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

describe('model yiqilganda idoraga xabar', () => {
  const card = {
    type: 'tell_office',
    token: 't',
    params: { names: ['Rahbar'], text: 'mashinam buzildi' },
  };
  const say = (withCard: boolean) => {
    const service = setup('', {
      fail: emptyBalanceError(),
      card: withCard ? card : undefined,
    });
    // O'z kaliti bo'lmasa xato o'zgarmaydi.
    Object.assign((service as unknown as { usage: object }).usage, {
      ownKeyError: (e: unknown) => e,
    });
    return service.ask({ message: 'mashinam buzildi' }, user);
  };

  it('karta baribir chiqadi', async () => {
    const r = (await say(true)) as { actions?: unknown[]; answer: string };
    expect(r.actions).toMatchObject([card]);
    expect(r.answer).toContain('Kartani tekshiring');
  });

  it('karta bo‘lmasa — xato o‘zgarmay qaytadi', async () => {
    await expect(say(false)).rejects.toMatchObject({ code: 'balance' });
  });
});

describe('AI kim bilan gaplashayotganini va suhbat boshini biladi', () => {
  it('ism va 6 xabardan oldingi gap modelga boradi', async () => {
    const sent = jest.fn();
    const history = [
      { role: 'user', text: 'Mijozning ismi Akrom, Yangiobod 31-uy' },
      { role: 'assistant', text: 'Tushundim' },
      ...Array.from({ length: 10 }, (_, i) => ({
        role: i % 2 ? 'assistant' : 'user',
        text: `gap ${i}`,
      })),
    ];
    await setup(HEAD, { sent }).ask(
      { message: 'Men kimman?', history } as never,
      user,
    );
    const input = (
      sent.mock.calls as Array<
        [{ systemInstruction: string; history: Array<{ text: string }> }]
      >
    )[0][0];
    expect(input.systemInstruction).toContain('Abbos Ibragimov');
    expect(input.history[0].text).toContain('Yangiobod 31-uy');
  });
});

describe('yangi buyurtma: yolg‘on «ocholmayman» o‘rniga savol', () => {
  const DENIAL =
    'Bazada bunday mijoz yo‘q — kartani ham, buyurtmani ham o‘zim ocholmayman (menda bunday amal yo‘q).';
  const say = async (message: string, canOpenOrder: boolean) =>
    (await setup(DENIAL, { canOpenOrder }).ask(
      { message, richUi: true },
      user,
    )) as { answer: string; suggestions: string[]; model: string };

  it('tanilmagan so‘rov — modelsiz so‘raladi', async () => {
    const r = await say(
      '90 123 45 67 raqamiga buyurtma qabul qiling, Jasur',
      true,
    );
    expect(r.answer).toMatch(/^Yangi buyurtma ochaymi\?/);
    expect(r.model).toBe('template');
    expect(r.suggestions).toEqual(['Ha, och', 'Yo‘q']);
  });

  it('model rad etsa ham xodimga savol chiqadi', async () => {
    const r = await say(
      'Jasur degan mijozga buyurtma kerakligini hisobga ol',
      true,
    );
    expect(r.answer).toMatch(/^Yangi buyurtma ochaymi\?/);
    expect(r.model).toBe('soxta');
    expect(r.suggestions).toEqual(['Ha, och', 'Yo‘q']);
  });

  it('oqimda yolg‘on gap chiqib ulgursa ham yakuniy javob — savol', async () => {
    const streamed: string[] = [];
    // Ekran va ovozli suhbat YAKUNIY `answer` ni oladi, oqim matnini emas.
    const r = (await setup(DENIAL).ask(
      { message: 'Jasur degan mijozga buyurtma kerakligini hisobga ol' },
      user,
      undefined,
      { onText: (d) => streamed.push(d), onReset: () => undefined },
    )) as { answer: string };
    expect(streamed.join('')).toContain('ocholmayman');
    expect(r.answer).not.toContain('ocholmayman');
    expect(r.answer).toMatch(/^Yangi buyurtma ochaymi\?/);
  });

  it('huquqi yo‘q xodimga «ocholmayman» — rost, o‘zgarmaydi', async () => {
    const r = await say('90 123 45 67 raqamiga buyurtma qabul qiling', false);
    expect(r.answer).toContain('ocholmayman');
  });
});

describe('amal: model gapni bo‘laklaydi, kartani server chiqaradi (2026-12-29)', () => {
  const CARD = { type: 'assign_driver', token: 't', params: {} };
  const go = (
    message: string,
    act: Array<Record<string, unknown>>,
    prepare: jest.Mock,
    answer = 'Yozib qo‘ydim.',
  ) =>
    setup(answer, { act, prepare }).ask(
      { message, richUi: true },
      user,
    ) as Promise<{
      answer: string;
      model: string;
      actions?: unknown[];
    }>;

  it('qoidaga tushmagan buyruq — karta va shablon matn', async () => {
    const prepare = jest
      .fn()
      .mockResolvedValue({ proposals: [CARD], rejected: [] });
    const args = { kind: 'assign_worker', order: '15', person: 'Sardor' };
    const r = await go('№ 15 ga Sardorni yubor', [args], prepare);
    expect(r.actions).toMatchObject([CARD]);
    expect(r.answer).toMatch(/^Kartani tekshiring/);
    expect(prepare.mock.calls[0][0]).toEqual(args);
    expect((prepare.mock.calls[0][1] as { said: string }).said).toContain(
      'Sardorni yubor',
    );
  });

  it('ikki ish — ikki karta, model matni ko‘rinmaydi', async () => {
    const prepare = jest
      .fn()
      .mockResolvedValue({ proposals: [CARD], rejected: [] });
    const r = await go(
      '15 ga Sardorni, 4 ga Rustamni yubor va menga xabar ber',
      [
        { kind: 'assign_worker', order: '15', person: 'Sardor' },
        { kind: 'assign_worker', order: '4', person: 'Rustam' },
      ],
      prepare,
    );
    expect(r.actions).toHaveLength(2);
    expect(r.answer).not.toContain('Yozib');
  });

  it('yetishmagan narsa — server savoli', async () => {
    const prepare = jest.fn().mockResolvedValue({
      proposals: [],
      rejected: [],
      ask: { id: 'cancel_reason' },
    });
    const r = await go(
      '15 kerakmas ekan',
      [{ kind: 'cancel_order', order: '15' }],
      prepare,
    );
    expect(r.answer).toMatch(/^Nega bekor qilinadi/);
    expect(r.actions).toEqual([]);
  });

  it('rad — sababini model aytadi, yolg‘on «qildim» chiqmaydi', async () => {
    const prepare = jest
      .fn()
      .mockResolvedValue({ proposals: [], rejected: ['№ 15 topilmadi'] });
    const r = await go(
      '15 ga Sardorni yubor',
      [{ kind: 'assign_worker', order: '15', person: 'Sardor' }],
      prepare,
      '№ 15 buyurtma topilmadi. Raqamini tekshiring.',
    );
    expect(r.answer).toContain('topilmadi');
    expect(r.actions).toEqual([]);
  });

  it('karta javobi keshlanmaydi — ikkinchi safar ham karta bor', async () => {
    const prepare = jest
      .fn()
      .mockResolvedValue({ proposals: [CARD], rejected: [] });
    const service = setup('', {
      act: [{ kind: 'assign_worker', order: '15', person: 'Sardor' }],
      prepare,
    });
    for (let i = 0; i < 2; i += 1) {
      const r = (await service.ask(
        { message: '№ 15 ga Sardorni yubor', richUi: true },
        user,
      )) as { actions?: unknown[]; cached?: boolean };
      expect(r.actions).toMatchObject([CARD]);
      expect(r.cached).toBe(false);
    }
  });

  it('«Chiqim yoza olasanmi?» — modelsiz aniq javob', async () => {
    const sent = jest.fn();
    const r = (await setup('Yo‘q, qila olmayman.', { sent }).ask(
      { message: 'CHiqim yozolasanmi ?' },
      user,
    )) as { answer: string };
    expect(r.answer).toMatch(/^Ha, qila olaman/);
    expect(sent).not.toHaveBeenCalled();
  });
});
