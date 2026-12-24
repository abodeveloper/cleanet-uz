import type { GeminiTurn } from '../gemini.client';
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
