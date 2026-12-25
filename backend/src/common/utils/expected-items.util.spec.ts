import {
  expectedItemsText,
  normalizeExpectedItems,
} from './expected-items.util';

describe('mijoz aytgan taxminiy buyumlar', () => {
  it('bo‘sh, nolli va nomsiz qatorlar tashlanadi — hech narsa qolmasa null', () => {
    expect(normalizeExpectedItems(undefined)).toBeNull();
    expect(normalizeExpectedItems([])).toBeNull();
    expect(
      normalizeExpectedItems([
        { name: ' ', count: 3 },
        { name: 'Gilam', count: 0 },
      ]),
    ).toBeNull();
  });

  it('bir xil nom qo‘shiladi, notanish rasm turi null', () => {
    expect(
      normalizeExpectedItems([
        { name: 'Gilam', kind: 'carpet', count: 2 },
        { name: 'gilam ', kind: 'carpet', count: 1 },
        { name: 'Parda', kind: 'nimadir', count: 1 },
      ]),
    ).toEqual([
      { name: 'Gilam', kind: 'carpet', count: 3 },
      { name: 'Parda', kind: null, count: 1 },
    ]);
  });

  it('tarix matni', () => {
    expect(expectedItemsText(null)).toBeNull();
    expect(
      expectedItemsText([
        { name: 'Gilam', kind: 'carpet', count: 3 },
        { name: 'Parda', kind: 'curtain', count: 1 },
      ]),
    ).toBe('Gilam: 3, Parda: 1');
  });
});
