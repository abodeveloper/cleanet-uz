import {
  effectiveDeliveryStopRank,
  isNextDeliveryStop,
  moveDeliveryStop,
  nextDeliveryStopRank,
  reindexDeliveryStops,
  reorderDeliveryStopsByIndex,
} from './delivery-route';

describe('yetkazish reysi tartibi', () => {
  it('ranksiz — oxirida', () => {
    expect(effectiveDeliveryStopRank(null)).toBeGreaterThan(100);
    expect(effectiveDeliveryStopRank(1)).toBe(1);
  });

  it('keyingi manzil — eng kichik rank', () => {
    expect(isNextDeliveryStop(1, [2, 3])).toBe(true);
    expect(isNextDeliveryStop(2, [1, 3])).toBe(false);
    expect(isNextDeliveryStop(null, [1])).toBe(false);
    expect(isNextDeliveryStop(null, [null])).toBe(true);
    expect(isNextDeliveryStop(1, [])).toBe(true);
  });

  it('reindex 1…n', () => {
    expect(reindexDeliveryStops(['a', 'b', 'a', ''])).toEqual([
      { orderId: 'a', rank: 1 },
      { orderId: 'b', rank: 2 },
    ]);
  });

  it('yangi yuk — max+1', () => {
    expect(nextDeliveryStopRank([1, 3, null])).toBe(4);
    expect(nextDeliveryStopRank([])).toBe(1);
  });

  it('yuqoriga / pastga', () => {
    expect(moveDeliveryStop(['a', 'b', 'c'], 'b', 'up')).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(moveDeliveryStop(['a', 'b', 'c'], 'a', 'up')).toBeNull();
    expect(moveDeliveryStop(['a', 'b', 'c'], 'c', 'down')).toBeNull();
  });

  it('sudrab tartib', () => {
    expect(reorderDeliveryStopsByIndex(['a', 'b', 'c'], 0, 2)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(reorderDeliveryStopsByIndex(['a', 'b', 'c'], 2, 0)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(reorderDeliveryStopsByIndex(['a', 'b'], 0, 0)).toBeNull();
    expect(reorderDeliveryStopsByIndex(['a'], 0, 1)).toBeNull();
  });
});
