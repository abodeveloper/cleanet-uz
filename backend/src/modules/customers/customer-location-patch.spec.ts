import {
  isPinConfirmOnly,
  resolveCustomerLocationUpdate,
} from './customer-location-patch';

describe('resolveCustomerLocationUpdate', () => {
  const base = {
    address: 'Chilonzor 9',
    locationLat: '41.3',
    locationLng: '69.2',
  };

  it('o‘zgarish bo‘lmasa null qaytaradi', () => {
    expect(
      resolveCustomerLocationUpdate(base, {
        address: 'Chilonzor 9',
        locationLat: 41.3,
        locationLng: 69.2,
      }),
    ).toBeNull();
  });

  it('decimal satr va JS raqamini teng deb hisoblaydi', () => {
    expect(
      resolveCustomerLocationUpdate(
        {
          address: 'Chilonzor 9',
          locationLat: '41.300000',
          locationLng: '69.200000',
        },
        { locationLat: 41.3, locationLng: 69.2 },
      ),
    ).toBeNull();
  });

  it('faqat manzil matni o‘zgarsa yamoq qaytaradi', () => {
    expect(
      resolveCustomerLocationUpdate(base, {
        address: 'Yunusobod 1',
      }),
    ).toEqual({ address: 'Yunusobod 1' });
  });

  it('koordinata qo‘yilsa yamoqqa tushadi', () => {
    expect(
      resolveCustomerLocationUpdate(
        { address: 'Chilonzor 9', locationLat: null, locationLng: null },
        { address: 'Chilonzor 9', locationLat: 41.31, locationLng: 69.25 },
      ),
    ).toEqual({ locationLat: 41.31, locationLng: 69.25 });
  });

  it('bo‘sh manzil — tozalash', () => {
    expect(
      resolveCustomerLocationUpdate(base, { address: '  ' }),
    ).toEqual({ address: '' });
  });

  it('nuqta ko‘chsa manba ham yoziladi', () => {
    expect(
      resolveCustomerLocationUpdate(
        { address: null, locationLat: null, locationLng: null },
        { locationLat: 41.31, locationLng: 69.25, locationSource: 'search' },
      ),
    ).toEqual({ locationLat: 41.31, locationLng: 69.25, locationSource: 'search' });
  });

  it('joyida turgan taxminiy nuqtani «aniq» deb belgilash — o‘zgarish', () => {
    const current = {
      address: 'Chilonzor 9',
      locationLat: '41.3100000',
      locationLng: '69.2500000',
      locationSource: 'search',
    };
    const patch = { locationLat: 41.31, locationLng: 69.25, locationSource: 'office' };
    expect(resolveCustomerLocationUpdate(current, patch)).toEqual(patch);
    // Shunchaki qayta saqlash (taxminiy → taxminiy) — o‘zgarish emas.
    expect(
      resolveCustomerLocationUpdate(current, { ...patch, locationSource: 'map' }),
    ).toBeNull();
    expect(isPinConfirmOnly(current, patch)).toBe(true);
    // Aniq nuqtani qayta yuborish — o‘zgarish emas.
    expect(
      resolveCustomerLocationUpdate({ ...current, locationSource: 'customer' }, patch),
    ).toBeNull();
  });
});
