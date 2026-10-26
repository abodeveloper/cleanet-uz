import {
  hasCustomerMapPin,
} from './customer-map-pin.util';

describe('mijoz xarita nuqtasi', () => {
  it('yaroqli pin', () => {
    expect(hasCustomerMapPin('41.3', '69.2')).toBe(true);
    expect(hasCustomerMapPin(41.3, 69.2)).toBe(true);
  });

  it('bo‘sh / nol / yaroqsiz', () => {
    expect(hasCustomerMapPin(null, '69')).toBe(false);
    expect(hasCustomerMapPin(0, 0)).toBe(false);
    expect(hasCustomerMapPin('', '')).toBe(false);
    expect(hasCustomerMapPin(91, 69)).toBe(false);
  });
});
