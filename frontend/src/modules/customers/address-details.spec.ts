import { describe, expect, it } from 'vitest';
import { addressHeadline, addressText, composeAddressDetails, parseAddressDetails, splitFullAddress } from './address-details';

describe('manzil tafsiloti ↔ maydonlar', () => {
  it('Kabinet matni ajraladi va qayta yig‘iladi', () => {
    const full = 'Uzar ko‘chasi, Yangi Choshtepa · 6-podyezd, 6-qavat, 145-xonadon · Mo‘ljal: Qulay market';
    const { address, details } = splitFullAddress(full);
    expect(address).toBe('Uzar ko‘chasi, Yangi Choshtepa');
    const p = parseAddressDetails(details);
    expect(p).toMatchObject({ entrance: '6', floor: '6', apartment: '145', landmark: 'Qulay market', rest: '' });
    expect(composeAddressDetails(p)).toBe('6-podyezd, 6-qavat, 145-xonadon · Mo‘ljal: Qulay market');
  });

  it('erkin matn yo‘qolmaydi', () => {
    const p = parseAddressDetails('yashil darvoza, 3-qavat');
    expect(p.floor).toBe('3');
    expect(p.rest).toBe('yashil darvoza');
    expect(composeAddressDetails(p)).toBe('3-qavat, yashil darvoza');
  });

  it('sarlavha: raqam ko‘cha bilan', () => {
    expect(addressHeadline('62, Uzar ko‘chasi, Yangi Chashtepa, Sergeli')).toEqual({
      title: 'Uzar ko‘chasi, 62',
      sub: 'Yangi Chashtepa, Sergeli',
    });
  });

  it('ekranga nuqtasiz chiqadi, saqlashda belgi qoladi', () => {
    expect(addressText(['Uzar ko‘chasi, 62 · 6-podyezd · Mo‘ljal: Qulay market', null, '6-podyezd'])).toBe(
      'Uzar ko‘chasi, 62, 6-podyezd, Mo‘ljal: Qulay market',
    );
  });
});
