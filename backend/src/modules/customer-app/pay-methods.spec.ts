import { customerPayMethods } from './pay-methods';

describe('customerPayMethods', () => {
  it('Click ulangan — Click tayyor, Payme tez kunda', () => {
    expect(customerPayMethods('click')).toEqual([
      { id: 'click', state: 'ready' },
      { id: 'payme', state: 'soon' },
    ]);
  });

  it('Click ulanmagan — tayyor tizim yo‘q', () => {
    expect(
      customerPayMethods(null)!.some(
        (m) => m.state === 'ready',
      ),
    ).toBe(false);
  });

  it('Rahmat — tanlov oynasi yo‘q: tizim uning sahifasida tanlanadi', () => {
    expect(customerPayMethods('rahmat')).toBeUndefined();
  });
});
