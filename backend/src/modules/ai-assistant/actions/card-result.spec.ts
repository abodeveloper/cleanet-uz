import { askIdOf, askText, directCommandOf } from './direct-command';
import { asksActionResult, withCardResults } from './card-result';

const READY = askText({ id: 'create_ready' }, 'uz-latn');
const COMMAND =
  'Dilnoza Karimovaga buyurtma yarat, 2 ta gilam, ertaga soat 10 da';
const dialog = (answer: string) => [
  { role: 'user' as const, text: COMMAND },
  { role: 'assistant' as const, text: answer },
];
const isAsk = (s: string) => askIdOf(s) !== null;

describe('karta natijasi haqidagi savol (owner 2026-12-25)', () => {
  const ASKED = [
    'Buyurtma yaratildimi?',
    'Yaratildimi?',
    'yaratilganmi',
    'yaratdingmi',
    'Буюртма яратилдими',
    'buyurtma ochildimi',
    'Buyurtmani ochdingmi?',
    'saqlandimi',
    'chiqim yozildimi',
    'bajarildimi?',
    'bajardingmi',
    'bajardingizmi',
    'tasdiqladim',
    'tasdiqladim, buyurtma bormi',
    'Bajarishni bosdim',
    'Yangi buyurtma bazaga tushdimi',
    'buyurtma bo‘ldimi',
    'заказ создан?',
    'Заказ создался?',
    'я подтвердил',
    'was the order created?',
  ];
  it.each(ASKED)('«%s» — natija savoli, yangi karta ochilmaydi', (q) => {
    expect(asksActionResult(q)).toBe(true);
    expect(directCommandOf(q, dialog(READY))).toBeNull();
  });

  it.each([
    COMMAND,
    'Umid ishni boshladimi',
    'kassa yopildimi',
    'Bugun nechta buyurtma ochildi?',
    'yangi buyurtma och',
    'manzili Chilonzor 5',
    'ha',
    'tasdiqlayman',
    '100 ming benzinga yoz',
    'создай заказ',
    'create an order',
  ])('«%s» — natija savoli emas', (q) => {
    expect(asksActionResult(q)).toBe(false);
  });

  it('karta bosilmagan bo‘lsa tuzatish avvalgidek ishlaydi', () => {
    const open = withCardResults(READY, [{ state: 'pending' }], isAsk);
    expect(open).toContain('HALI TASDIQLANMAGAN');
    expect(directCommandOf('vaqti ertaga 15:00', dialog(open))?.kind).toBe(
      'create_order',
    );
  });

  it.each(['done', 'cancelled'] as const)(
    'karta %s — zanjir yopiq: keyingi gap ikkinchi buyurtma ochmaydi',
    (state) => {
      const closed = withCardResults(
        READY,
        [{ state, text: 'Buyurtma № 45 ochildi' }],
        isAsk,
      );
      expect(closed).toContain('№ 45');
      expect(closed).not.toContain('Bosilmaguncha');
      for (const next of ['vaqti ertaga 15:00', 'ha', 'manzili Chilonzor 5']) {
        expect(directCommandOf(next, dialog(closed))).toBeNull();
      }
    },
  );

  it('model yozgan oddiy javob saqlanadi, natija boshida', () => {
    const t = withCardResults('Haydovchi bo‘sh.', [{ state: 'done' }], isAsk);
    expect(t).toMatch(/^\(Tasdiq kartasi: BAJARILDI.*\)\nHaydovchi bo‘sh\.$/);
    expect(withCardResults('x', undefined, isAsk)).toBe('x');
  });
});
