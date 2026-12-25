import type { GeminiTurn } from '../gemini.client';
import { withCardResults } from './card-result';
import { askText, directCommandOf } from './direct-command';
import { parseWindow } from './action-when';
import { AssistantOrderActionsService } from './assistant-order-actions.service';
import { asksSameAsLast, parseCreateOrder } from './order-action-rules';
import type { AssistantActionProposal } from './assistant-actions';

/** Buyurtma suhbati — haqiqiy gaplar (rol sinovi, 2026-12-25). Modelsiz. */
const NOW = new Date('2026-12-25T06:00:00Z');

function service() {
  return new AssistantOrderActionsService(
    { findOne: () => Promise.resolve(null) } as never,
    {
      byPhone: () => Promise.resolve([]),
      byName: () => Promise.resolve([]),
      byTail: () => Promise.resolve([]),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
}

/** Suhbatni haqiqiy savollar bilan yuritadi: har javobda server nima deydi. */
async function talk(turns: string[]) {
  const history: GeminiTurn[] = [];
  const out: string[] = [];
  let card: AssistantActionProposal | null = null;
  for (const text of turns) {
    const cmd = directCommandOf(text, history);
    if (cmd?.kind !== 'create_order') return { out: [...out, 'boshqa'], card };
    const r = await service().proposeCreate(
      cmd,
      { userId: 'u', companyId: 'c', role: 'operator' } as never,
      ((type: string, params: unknown) =>
        Promise.resolve({ type, params, token: 't' })) as never,
      null,
    );
    card = r.proposals[0] ?? null;
    out.push(card ? 'karta' : (r.ask?.id ?? r.rejected.join()));
    history.push({ role: 'user', text }, {
      role: 'assistant',
      text: askText(r.ask ?? { id: 'create_ready' }, 'uz-latn'),
    } as GeminiTurn);
  }
  return { out, card };
}

describe('buyurtma suhbati', () => {
  it.each([
    'yangi zakaz',
    'Yangi buyurtma',
    'yangi buyurtma bor',
    'yana bitta yangi zakaz',
  ])('«%s» — suhbat boshlanadi', (text) =>
    expect(directCommandOf(text)?.kind).toBe('create_order'),
  );
  it.each([
    'yangi buyurtma qanday ochiladi',
    'yangi buyurtmalar nechta',
    'yangi zakaz keldimi?',
  ])('«%s» — savol', (text) => expect(directCommandOf(text)).toBeNull());

  it('ism o‘rniga manzil va vaqt yozilsa aylanib qolmaydi', async () => {
    const { out, card } = await talk([
      'mijoz qo‘ng‘iroq qildi divan yuvdirmoqchi uyida',
      '99 888 77 66',
      'Sergeli 5 mavze',
      'ertaga soat 11 da',
    ]);
    expect(out.filter((x) => x === 'create_name')).toHaveLength(1);
    expect(out[out.length - 1]).toBe('karta');
    expect(card?.params).toMatchObject({
      mode: 'on_site',
      address: expect.stringContaining('Sergeli 5'),
      window: expect.objectContaining({ kind: 'exact' }),
      unknown: ['name'],
    });
  });

  it('«bugun kech 7 da» — 19:00, izohda butun gap takrorlanmaydi', () => {
    for (const said of [
      'bugun kech 7 da',
      'bugun kech soat 7 larda',
      'bugun kechki 7 da',
    ]) {
      expect(parseWindow(said, NOW).window).toMatchObject({
        kind: 'exact',
        at: new Date('2026-12-25T14:00:00Z'),
      });
    }
    expect(parseWindow('kech 3 ta gilam', NOW).window).toBeNull();
  });

  it('«divan yuvdirmoqchi uyida» — joyida yuvish', () => {
    expect(parseCreateOrder(['divan yuvdirmoqchi uyida']).mode).toBe('on_site');
    expect(
      parseCreateOrder(['gilamini yuvdirmoqchi, uyidan olib keting']).mode,
    ).toBe('workshop');
  });

  it('«xuddi oldingidek»', () => {
    for (const q of [
      'xuddi oldingidek',
      'avvalgisiday',
      'o‘tgan safargidek',
      'как в прошлый раз',
    ]) {
      expect(asksSameAsLast(q)).toBe(true);
    }
    expect(asksSameAsLast('oldingi buyurtmasi qayerda')).toBe(false);
  });

  it('kartadan keyin «bekor qil kerakmas» — to‘xtatiladi', () => {
    const h = [
      { role: 'user', text: 'Kamolaga buyurtma och' },
      { role: 'assistant', text: askText({ id: 'create_ready' }, 'uz-latn') },
    ] as GeminiTurn[];
    for (const q of [
      'bekor qil kerakmas',
      'kerak emas, bekor qil',
      'bekor qil',
    ]) {
      expect(directCommandOf(q, h)?.stopped).toBe(true);
    }
  });
});

describe('buyurtma buyrug‘i qaytarilsa aytilganlar yo‘qolmaydi (ovozli suhbat)', () => {
  const NAMED =
    'Akrom Komilov nomiga 93-527-61-91 raqamiga buyurtma ochish kerak.';
  const PLACE =
    'Karmana tumani, Yangiobod ko‘chasi 31-uy manzili bo‘yicha Akrom Komilovga buyurtma oching.';

  it('telefon, keyin manzil — bitta buyurtma suhbati', async () => {
    const { out, card } = await talk([NAMED, PLACE]);
    expect(out).toEqual(['create_details', 'karta']);
    expect(JSON.stringify(card)).toMatch(/935276191/);
  });

  it('manzil, keyin telefon — manzil ajratuvchi modelga baribir boradi', () => {
    const phone =
      'Akrom Komilov nomiga 93-527-61-91 raqami bilan buyurtma oching.';
    const history = [
      { role: 'user', text: PLACE },
      {
        role: 'assistant',
        text: askText({ id: 'create_not_found' }, 'uz-latn'),
      },
    ] as GeminiTurn[];
    expect(directCommandOf(phone, history)).toMatchObject({
      command: PLACE,
      answers: [{ ask: 'create_not_found', text: phone }],
    });
    // Keyingi oddiy javobda ham manzil aytilgan gap zanjirda qoladi.
    const later = [
      ...history,
      { role: 'user', text: phone },
      {
        role: 'assistant',
        text: askText({ id: 'create_details' }, 'uz-latn'),
      },
    ] as GeminiTurn[];
    expect(directCommandOf('ertaga soat 14 da', later)).toMatchObject({
      command: PLACE,
      answers: [
        { ask: 'create_not_found', text: phone },
        { ask: 'create_details', text: 'ertaga soat 14 da' },
      ],
    });
  });

  it('boshqa odam yoki kimligi aytilmagan — yangi buyurtma', () => {
    const history = [
      { role: 'user', text: PLACE },
      {
        role: 'assistant',
        text: askText({ id: 'create_not_found' }, 'uz-latn'),
      },
    ] as GeminiTurn[];
    for (const text of [
      'Sardor Rahimovga buyurtma och',
      'Yangi buyurtma yarat',
    ]) {
      expect(directCommandOf(text, history)).toMatchObject({
        command: text,
        answers: [],
      });
    }
  });

  it('kartasi bosilgan buyurtma davom ettirilmaydi', () => {
    const history = [
      { role: 'user', text: NAMED },
      {
        role: 'assistant',
        text: withCardResults(
          askText({ id: 'create_ready' }, 'uz-latn'),
          [{ state: 'done', text: '№ 15 ochildi' }],
          () => true,
        ),
      },
    ] as GeminiTurn[];
    expect(
      directCommandOf('Akrom Komilovga yana buyurtma och', history)?.answers,
    ).toEqual([]);
  });
});
