import { movedElsewhere } from './telegram-customer-lookup';

describe('botdagi 📍 — boshqa joymi', () => {
  const card = {
    address: 'Sergeli 7',
    locationLat: '41.2205000',
    locationLng: '69.2230000',
  };
  it('yarim kilometrdan uzoq — boshqa manzil, matn ham almashadi', () => {
    expect(movedElsewhere(card, { lat: 41.365, lng: 69.289 })).toBe(true);
  });
  it('yaqin joy — nuqta aniqlashdi; matnsiz yoki nuqtasiz kartada hukm yo‘q', () => {
    expect(movedElsewhere(card, { lat: 41.2215, lng: 69.2235 })).toBe(false);
    const far = { lat: 41.365, lng: 69.289 };
    expect(movedElsewhere({ ...card, address: null }, far)).toBe(false);
    expect(
      movedElsewhere({ ...card, locationLat: null, locationLng: null }, far),
    ).toBe(false);
  });
});
