import { spokenUzbek } from './spoken-uzbek';

describe('ovozda «sex», yozuvda «tsex» (egasi, 2026-12-29)', () => {
  it.each([
    ['Tsexda 10 ta, tsexga 2 ta', 'Sexda 10 ta, sexga 2 ta'],
    ['Buyum цехда, ўша жойда', 'Buyum сехда, ўша жойда'],
    // Ruscha gapda «цех» to'g'ri o'qiladi.
    ['Заказ в цехе', 'Заказ в цехе'],
    ['Buyurtma tayyor', 'Buyurtma tayyor'],
  ])('%s', (text, said) => expect(spokenUzbek(text)).toBe(said));
});
