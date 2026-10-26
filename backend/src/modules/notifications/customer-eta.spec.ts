import {
  DELIVERY_STOP_DWELL_MINUTES,
  accumulateDeliveryEta,
  canPromiseDirectEta,
  customerEtaDurationRu,
  customerEtaDurationUz,
  customerEtaFactPair,
  formatCustomerEtaValue,
  parseCustomerCoord,
} from './customer-eta';

describe('mijoz yo‘l taxmini', () => {
  it('olib kelishda ko‘p manzilda raqam aytilmaydi', () => {
    expect(canPromiseDirectEta(0)).toBe(true);
    expect(canPromiseDirectEta(1)).toBe(false);
    expect(canPromiseDirectEta(3)).toBe(false);
  });

  it('reys zanjiri — oldingi manzil kutishi qo‘shiladi', () => {
    expect(accumulateDeliveryEta([])).toBeNull();
    expect(
      accumulateDeliveryEta([{ km: 3.9, minutes: 7, approx: false }]),
    ).toEqual({ km: 3.9, minutes: 7, approx: false });
    expect(
      accumulateDeliveryEta([
        { km: 2, minutes: 5, approx: false },
        { km: 3.1, minutes: 8, approx: false },
      ]),
    ).toEqual({
      km: 5.1,
      minutes: 5 + 8 + DELIVERY_STOP_DWELL_MINUTES,
      approx: true,
    });
  });

  it('daqiqa va soat', () => {
    expect(customerEtaDurationUz(7)).toBe('7 daqiqa');
    expect(customerEtaDurationUz(90)).toBe('1 soat 30 daqiqa');
    expect(customerEtaDurationRu(7)).toBe('7 мин');
    expect(customerEtaDurationRu(60)).toBe('1 ч');
  });

  it('≈ belgisi taxminda', () => {
    expect(
      formatCustomerEtaValue({ km: 3.9, minutes: 7, approx: true }, 'uz'),
    ).toBe('≈ 3,9 km · 7 daqiqa');
    expect(
      formatCustomerEtaValue({ km: 3.9, minutes: 7, approx: false }, 'ru'),
    ).toBe('3,9 km · 7 мин');
  });

  it('fakt juftligi', () => {
    expect(
      customerEtaFactPair({ km: 2, minutes: 5, approx: false }, 'uz'),
    ).toEqual(['Taxminan qoldi', '2 km · 5 daqiqa']);
  });

  it('koordinata tekshiruvi', () => {
    expect(parseCustomerCoord('41.3', '69.2')).toEqual({
      lat: 41.3,
      lng: 69.2,
    });
    expect(parseCustomerCoord(null, '69')).toBeNull();
    expect(parseCustomerCoord(0, 0)).toBeNull();
  });
});
