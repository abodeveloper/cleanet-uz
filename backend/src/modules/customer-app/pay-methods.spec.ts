import { customerPayMethods } from './pay-methods';

describe('customerPayMethods', () => {
  it('Click ulangan — Click tayyor, Payme tez kunda', () => {
    expect(customerPayMethods({ clickReady: true })).toEqual([
      { id: 'click', state: 'ready' },
      { id: 'payme', state: 'soon' },
    ]);
  });

  it('Click ulanmagan — tayyor tizim yo‘q', () => {
    expect(
      customerPayMethods({ clickReady: false }).some(
        (m) => m.state === 'ready',
      ),
    ).toBe(false);
  });
});
