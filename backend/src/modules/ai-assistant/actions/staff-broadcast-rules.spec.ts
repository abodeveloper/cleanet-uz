import { parseCustomerMessage } from './customer-message-rules';
import { parseStaffBroadcast } from './staff-broadcast-rules';

describe('hamma xodimga birdan xabar', () => {
  it.each([
    [
      "ertaga hamma ishchilarga ayt soat 8 da yig'ilish",
      'all',
      "Ertaga soat 8 da yig'ilish",
    ],
    ['hammaga yoz: bugun erta ketamiz', 'all', 'Bugun erta ketamiz'],
    [
      'haydovchilarga ayt mashinani yuvib qo‘yishsin',
      'driver',
      'Mashinani yuvib qo‘yishing',
    ],
    [
      'yuvuvchilarga № 6 ni birinchi yuvinglar deb ayt',
      'washer',
      '№ 6 ni birinchi yuvinglar',
    ],
    [
      'barcha xodimlarga xabar yubor ertaga dam olish kuni',
      'all',
      'Ertaga dam olish kuni',
    ],
  ])('«%s»', (said, group, text) => {
    expect(parseStaffBroadcast(said)).toEqual({ group, text });
  });
  it('kirillda, matn asl yozuvida', () => {
    expect(parseStaffBroadcast('ҳаммага айт эртага йиғилиш')).toEqual({
      group: 'all',
      text: 'Эртага йиғилиш',
    });
  });
  it.each([
    'mijozlarga ayt aksiya bor',
    'Umidga ayt ertaga kelsin',
    'haydovchilarga pul ber',
    'hammaga xabar yuborsa bo‘ladimi?',
    'haydovchilar qancha ishladi',
  ])('«%s» — yo‘q', (said) => {
    expect(parseStaffBroadcast(said)).toBeNull();
    if (/^hammaga|^haydovchilarga/.test(said)) {
      expect(parseCustomerMessage(said)).toBeNull();
    }
  });
});
