import {
  explainButtons,
  orderWaysSaid,
  orderWaysText,
  withoutButtonHints,
} from './button-hints';
import { inScript } from '../customer-bot-ai/customer-bot-ai-rules';
import { withBotLocale } from './telegram-locale';

const app = (path: string, text: string) => ({
  text,
  web_app: { url: `https://app.test/tg/c1${path}` },
});
const order = app('/new', 'Buyurtma berish');
const run = (over: Partial<Parameters<typeof explainButtons>[0]> = {}) =>
  explainButtons({
    rows: [[order]],
    answer: 'Ha, yuvamiz!',
    priced: false,
    orderWaySaid: false,
    ...over,
  });

describe('AI javobi ostidagi tugma izohsiz chiqmaydi', () => {
  it('buyurtma: ikkala yo‘l aytiladi, summa bo‘lsa buyum qayta so‘ralmaydi', () => {
    expect(run().hints[0]).toContain('nima yuvdirishingizni va manzilingizni');
    expect(run().hints[0]).toContain('«Buyurtma berish»');
    expect(run({ priced: true }).hints[0]).toContain('manzilingizni yozing');
    expect(run({ priced: true }).hints[0]).not.toContain('nima yuvdir');
    // Javob manzilni o'zi so'ragan — takrorlanmaydi.
    expect(
      run({ answer: 'Manzilingizni yozing.', priced: true }).hints[0],
    ).not.toContain('manzil');
  });

  it('aytilgan bo‘lsa — tugma faqat yangi summa bilan, qisqa gapda', () => {
    expect(run({ orderWaySaid: true })).toEqual({ rows: [], hints: [] });
    const again = run({ orderWaySaid: true, priced: true });
    expect(again.rows).toHaveLength(1);
    expect(again.hints[0].length).toBeLessThan(run().hints[0].length);
  });

  it('har tugmaning izohi bor; model nomini aytgan bo‘lsa takrorlanmaydi', () => {
    for (const b of [
      app('/prices', 'Narxlar va hisoblash'),
      app('/orders', 'Buyurtmalarim'),
      app('', 'Hisobimni ko‘rish'),
      { text: '📞 Aloqa', callback_data: 'ai:contact' },
      { text: '💳 № 5: 20 000 so‘m', callback_data: 'pay:o1' },
    ])
      expect(run({ rows: [[b]] }).hints).toHaveLength(1);
    expect(
      run({
        rows: [[{ text: '📞 Aloqa', callback_data: 'ai:contact' }]],
        answer: '«Aloqa» tugmasini bosing.',
      }).hints,
    ).toEqual([]);
  });

  it('tarixda taniladi va modelga berilmaydi — uch yozuvda', () => {
    const uz = orderWaysText('Buyurtma berish', false);
    const ru = withBotLocale('ru', () => orderWaysText('Оформить заказ', true));
    for (const hint of [uz, inScript(uz, 'uz-cyrl'), ru]) {
      expect(orderWaysSaid(`Javob.\n\n${hint}`)).toBe(true);
      expect(withoutButtonHints(`Javob.\n\n${hint}`)).toBe('Javob.');
    }
    expect(orderWaysSaid('Buyurtmani ertaga olib ketamiz.')).toBe(false);
    const short = run({ orderWaySaid: true, priced: true }).hints[0];
    expect(withoutButtonHints(`Javob.\n${short}`)).toBe('Javob.');
  });
});
