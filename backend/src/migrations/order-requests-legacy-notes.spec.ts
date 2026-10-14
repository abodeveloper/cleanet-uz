import { parseLegacyRequestNotes } from './1792680000000-OrderRequestsLegacyNotes';

describe('eski bot so‘rovi izohi → maydonlar', () => {
  it('skrinshotdagi yozuv to‘liq ajraladi', () => {
    expect(
      parseLegacyRequestNotes(
        'Telegram botdan buyurtma so‘rovi · Bajarish: sexda yuvish · Xizmatlar: Gilam · Qulay vaqt: Bugun · Manzil: lokatsiya yuborilgan · Izoh: Iltimos tezroq aloqaga chiqing',
      ),
    ).toEqual({
      fulfillmentMode: 'workshop',
      services: ['Gilam'],
      preferredWhen: 'today',
      addressText: null,
      locationSent: true,
      comment: 'Iltimos tezroq aloqaga chiqing',
    });
  });

  it('bilmaydi / yozilgan manzil / izohsiz', () => {
    expect(
      parseLegacyRequestNotes(
        'Telegram botdan buyurtma so‘rovi · Bajarish: joyida yuvish · Xizmatlar: mijoz bilmaydi · Qulay vaqt: Operator bilan kelishadi · Manzil: Chilonzor 5',
      ),
    ).toEqual({
      fulfillmentMode: 'on_site',
      services: [],
      preferredWhen: 'agree',
      addressText: 'Chilonzor 5',
      locationSent: false,
      comment: null,
    });
  });

  it('izoh ichidagi « · » yo‘qolmaydi; boshqa matnga tegilmaydi', () => {
    expect(
      parseLegacyRequestNotes(
        'Telegram botdan buyurtma so‘rovi · Xizmatlar: Gilam, Parda · Qulay vaqt: Ertaga · Izoh: 2 ta · 3×4',
      ),
    ).toMatchObject({
      services: ['Gilam', 'Parda'],
      preferredWhen: 'tomorrow',
      comment: '2 ta · 3×4',
    });
    expect(parseLegacyRequestNotes('Oddiy izoh')).toBeNull();
  });
});
