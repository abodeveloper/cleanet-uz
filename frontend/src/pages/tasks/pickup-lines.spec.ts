import { describe, expect, it } from 'vitest';
import {
  buildPickupPayload,
  buildPickupPayloadKeepingItems,
  pickupLinesFromItems,
  voidedLabelItemIds,
} from './pickup-lines';

const items = [
  { id: 'a', serviceId: 'gilam', quantity: 1 },
  { id: 'b', serviceId: 'gilam', quantity: 1 },
];

describe('pickup lines keep their item', () => {
  it('the stale frozen price is not sent back', () => {
    const lines = pickupLinesFromItems([{ id: 'a', serviceId: 'gilam', quantity: 1, unitPrice: '15000.00' }]);
    expect(buildPickupPayloadKeepingItems(lines)[0]).not.toHaveProperty('unitPrice');
  });

  it('edit lines carry itemId into the driver payload only', () => {
    const lines = pickupLinesFromItems(items);
    expect(buildPickupPayloadKeepingItems(lines).map((l) => l.itemId)).toEqual(['a', 'b']);
    // Boshqa endpointlar `itemId`ni bilmaydi (forbidNonWhitelisted).
    expect(buildPickupPayload(lines)[0]).not.toHaveProperty('itemId');
  });

  it('a saved weight survives an edit (kept in `area`), a carpet area is not a weight', () => {
    const lines = pickupLinesFromItems([
      { id: 'a', serviceId: 'parda', quantity: 1, area: '3.50' },
      { id: 'b', serviceId: 'gilam', quantity: 1, width: '2.00', length: '3.00', area: '6.00' },
    ]);
    expect(buildPickupPayloadKeepingItems(lines).map((l) => l.weight)).toEqual([3.5, undefined]);
  });

  it('skips empty lines without shifting itemIds', () => {
    const [a, b] = pickupLinesFromItems(items);
    const payload = buildPickupPayloadKeepingItems([{ ...a!, serviceId: '' }, b!]);
    expect(payload).toEqual([expect.objectContaining({ itemId: 'b' })]);
  });

  it('a printed item voids when removed or its service changes', () => {
    const [a, b] = pickupLinesFromItems(items);
    const printed = new Set(['a', 'b']);
    expect(voidedLabelItemIds([a!, b!], items, printed)).toEqual([]);
    expect(voidedLabelItemIds([a!], items, printed)).toEqual(['b']);
    expect(voidedLabelItemIds([{ ...a!, serviceId: 'adyol' }, b!], items, printed)).toEqual(['a']);
    expect(voidedLabelItemIds([a!], items, new Set())).toEqual([]);
  });
});
