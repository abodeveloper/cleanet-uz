import {
  WAREHOUSE_ORIGIN_MARKER,
  clearedOutboundDispatchFields,
  hasWarehouseOrigin,
  isWarehouseOriginMarker,
  releasedStorageFields,
  warehouseOriginSlot,
} from './order-storage.util';

describe('ombor kelib chiqishi', () => {
  it('joy kodi bo‘lsa uni eslab qoladi', () => {
    const patch = releasedStorageFields({
      warehouseLocation: 'A',
      storedAt: new Date(),
    });
    expect(patch.previousWarehouseLocation).toBe('A');
    expect(patch.warehouseLocation).toBeNull();
    expect(patch.storedAt).toBeNull();
  });

  it('joy bo‘sh, lekin omborda edi — belgi qo‘yiladi', () => {
    // Maydon o'chirilgan korxona: joy kodi yo'q, storedAt bor.
    const patch = releasedStorageFields({
      warehouseLocation: null,
      storedAt: new Date(),
    });
    expect(patch.previousWarehouseLocation).toBe(WAREHOUSE_ORIGIN_MARKER);
  });

  it('omborda bo‘lmagan buyumda xotira yo‘q', () => {
    const patch = releasedStorageFields({
      warehouseLocation: null,
      storedAt: null,
    });
    expect(patch.previousWarehouseLocation).toBeNull();
  });

  it('marker taklif slotiga tushmaydi', () => {
    expect(hasWarehouseOrigin(WAREHOUSE_ORIGIN_MARKER)).toBe(true);
    expect(isWarehouseOriginMarker(WAREHOUSE_ORIGIN_MARKER)).toBe(true);
    expect(warehouseOriginSlot(WAREHOUSE_ORIGIN_MARKER)).toBeNull();
    expect(warehouseOriginSlot('B2')).toBe('B2');
  });

  it('qaytganda sexdan-berish bayroqlari tozalanadi', () => {
    const patch = clearedOutboundDispatchFields();
    expect(patch.workshopReleasedAt).toBeNull();
    expect(patch.workshopDispatchStaffAt).toBeNull();
    expect(patch.workshopDispatchDriverAt).toBeNull();
    expect(patch.deliveryEnRouteAt).toBeNull();
    expect(patch.deliveryScheduledAt).toBeNull();
  });
});
