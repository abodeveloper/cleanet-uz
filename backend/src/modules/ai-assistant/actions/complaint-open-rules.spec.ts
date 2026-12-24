import { parseComplaintClose } from './order-change-rules';
import { parseComplaintOpen } from './complaint-open-rules';

describe('mijoz shikoyatini qayd etish', () => {
  it.each([
    [
      "Malika Rahimova gilami uchun shikoyat qildi dog'i ketmabdi",
      null,
      'stain',
    ],
    ['№ 4 bo‘yicha shikoyat yoz: gilam cheti yirtilgan', '4', 'damaged'],
    ['№ 7 mijozi juda norozi, haydovchi qo‘pol gapirdi', '7', 'service'],
    ['Kamola shikoyat qilyapti hali olib kelmadinglar deb', null, 'late'],
    ['№ 3 mijoz shikoyat qildi, qimmat ekan', '3', 'price'],
    ['клиент по заказу № 5 жалуется, пятно осталось', '5', 'stain'],
    ['№ 9 shikoyat och', '9', 'other'],
  ])('«%s»', (said, orderRef, reason) => {
    expect(parseComplaintOpen(said)).toMatchObject({
      orderRef,
      reason,
      note: said,
    });
  });
  it.each([
    'ochiq shikoyatlar bormi',
    'qaysi mijozlar shikoyat qildi',
    'shikoyatlarni ko‘rsat',
    '№ 5 shikoyatini yop: qayta yuvib berdik',
    'shikoyat qanday yoziladi',
    'bugun nechta shikoyat tushdi',
  ])('«%s» — yo‘q', (said) => {
    expect(parseComplaintOpen(said)).toBeNull();
  });
  it('yopish so‘rovi avvalgidek', () => {
    expect(
      parseComplaintClose('№ 5 shikoyatini yop: qayta yuvib berdik'),
    ).not.toBeNull();
  });
});
