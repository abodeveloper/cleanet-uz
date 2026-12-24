import {
  isCustomerMessage,
  parseCustomerMessage,
} from './customer-message-rules';

describe('mijozga xabar — xodimning o‘z so‘zlari', () => {
  it.each([
    ['mijozga ayt 10 daqiqada boraman', '', null, '10 daqiqada boraman'],
    ['Mijozga yozing: bugun kela olmaymiz', '', null, 'bugun kela olmaymiz'],
    ['mijozga 10 daqiqada boraman deb ayt', '', null, '10 daqiqada boraman'],
    [
      '№ 6 mijoziga yoz tushdan keyin boramiz',
      '',
      '6',
      'tushdan keyin boramiz',
    ],
    [
      'Kamolaga sms yubor gilami tayyor deb',
      'Kamola',
      null,
      'gilamingiz tayyor',
    ],
    [
      'Aziza Olimovaga xabar yubor: buyurtmasi tayyor',
      'Aziza Olimova',
      null,
      'buyurtmangiz tayyor',
    ],
    ['mijozga aytib qo‘y eshik oldida tursin', '', null, 'eshik oldida turing'],
  ])('«%s»', (said, who, orderRef, text) => {
    expect(parseCustomerMessage(said)).toMatchObject({ who, orderRef, text });
  });
  it('kirillda ham, matn asl yozuvida', () => {
    expect(
      parseCustomerMessage('мижозга айт 10 дақиқада бораман'),
    ).toMatchObject({
      explicit: true,
      text: '10 дақиқада бораман',
    });
  });
  it('ruscha buyruq', () => {
    expect(parseCustomerMessage('Сообщи клиенту, что ковер готов')).toEqual({
      who: '',
      orderRef: null,
      text: 'ковер готов',
      explicit: true,
    });
    expect(
      parseCustomerMessage('напиши клиенту № 6: будем через 10 минут'),
    ).toMatchObject({ orderRef: '6', text: 'будем через 10 минут' });
  });
  it('ismli gap ham amal so‘rovi, oddiy savol emas', () => {
    expect(isCustomerMessage('Kamolaga sms yubor gilami tayyor deb')).toBe(
      true,
    );
    expect(isCustomerMessage('Dilnoza Karimovaga yoz buyurtmasi tayyor')).toBe(
      true,
    );
    expect(isCustomerMessage('menga ayt tushum qancha')).toBe(false);
    expect(isCustomerMessage('qanday qilib mijozga xabar yuboraman')).toBe(
      false,
    );
    expect(isCustomerMessage('tushum 1 millionga yetsa ayt')).toBe(false);
  });
  it.each([
    'mijozga nima deb yozay?',
    'mijozga ayt',
    '№ 5 manziliga Yunusobod 3 deb yozib qo‘y',
    'haydovchilarga ayt ertaga erta kelsin',
    '№ 6 ga izoh yoz: eshik kodi 12',
    'menga ayt tushum qancha',
    'tushum 1 millionga yetsa ayt',
    'bugun nechta mijozga xabar yubordik',
    'mijozlarga aksiya haqida yozsak bo‘ladimi',
  ])('«%s» — xabar emas', (said) => {
    const r = parseCustomerMessage(said);
    expect(r === null || !r.explicit).toBe(true);
  });
});
