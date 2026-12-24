import { directCommandOf } from './direct-command';
import { OrderLifecycleStatus as S } from '../../../common/enums';
import { isActionRequest, parseWatchRequest } from './assistant-actions';
import { parseReminderRequest } from './explicit-actions';
import {
  daysToMonthDay,
  hasReached,
  isMoveRequest,
  moveMinutes,
  parseReach,
} from './reminder-rules';

/** Payshanba, Toshkent 12:00. */
const now = new Date('2026-12-24T07:00:00Z');
const parse = (t: string) => parseReminderRequest(t, now);

describe('takrorlanadigan eslatma', () => {
  it.each([
    [
      'har kuni soat 18 da kassani yopishni eslat',
      { repeat: 'daily', time: '18:00', note: 'kassani yopish' },
    ],
    [
      'har kuni kassani tekshirishni eslat',
      { repeat: 'daily', time: '09:00', note: 'kassani tekshirish' },
    ],
    [
      'Har dushanba soat 9:30 da yig‘ilishni eslat',
      { repeat: 'weekly', time: '09:30', dayOffset: 4 },
    ],
    [
      'dushanba kunlari soat 10 da hisobot topshirishni eslat',
      { repeat: 'weekly', time: '10:00', dayOffset: 4 },
    ],
    [
      'har oyning 5-sida soat 11 da soliq to‘lashni eslat',
      { repeat: 'monthly', repeatDay: 5, dayOffset: 12, time: '11:00' },
    ],
    [
      'har oy 25-sanada ijara pulini eslat',
      { repeat: 'monthly', repeatDay: 25, dayOffset: 1, time: '09:00' },
    ],
    ['har ish kuni soat 8 da davomatni eslat', { repeat: 'workdays' }],
    [
      'Ҳар куни соат 18 да кассани ёпишни эслат',
      { repeat: 'daily', time: '18:00' },
    ],
    [
      'напоминай каждый день в 18:00 закрыть кассу'.replace(
        'напоминай',
        'напомни',
      ),
      { repeat: 'daily', time: '18:00' },
    ],
    [
      'remind me every monday at 9:00 to call Sardor',
      { repeat: 'weekly', dayOffset: 4 },
    ],
  ])('«%s»', (q, want) => {
    expect(parse(q)).toMatchObject(want);
  });

  it('bir martalik so‘rov takrorga aylanmaydi', () => {
    for (const q of [
      'ertaga soat 9 da hisobotni eslat',
      'dushanba kuni soat 9 da hisobotni eslat',
      '3 kundan keyin gilamni eslat',
      '25-dekabr soat 10 da soliqni eslat',
    ]) {
      expect(parse(q)?.repeat).toBeUndefined();
    }
  });

  it('shu kunning o‘zi, soati hali kelmagan — bugundan boshlanadi', () => {
    expect(parse('har payshanba soat 18 da hisobotni eslat')).toMatchObject({
      time: '18:00',
    });
    expect(
      parse('har payshanba soat 18 da hisobotni eslat')?.dayOffset,
    ).toBeUndefined();
    expect(parse('har payshanba soat 9 da hisobotni eslat')?.dayOffset).toBe(7);
  });

  it('kun ichidagi takror yo‘q — jimgina bir martalik bo‘lib qolmaydi', () => {
    expect(parse('har 2 soatda suv ichishni eslat')?.unsupportedRepeat).toBe(
      true,
    );
    expect(parse('har soatda eslat navbatni')?.unsupportedRepeat).toBe(true);
  });

  it('31-sana qisqa oyda oxirgi kun', () => {
    const feb = new Date('2027-02-10T07:00:00Z');
    expect(daysToMonthDay(31, '09:00', feb)).toBe(18);
    // Bugun 24, soat 12:00: 09:00 o'tgan — keyingi oy.
    expect(daysToMonthDay(24, '09:00', now)).toBe(31);
    expect(daysToMonthDay(24, '18:00', now)).toBe(0);
  });
});

describe('uzoq muddat', () => {
  it('oy va yil bilan aytilsa', () => {
    expect(parse('3 oydan keyin sug‘urtani yangilashni eslat')).toMatchObject({
      minutes: 90 * 1440,
      note: 'sug‘urtani yangilash',
    });
    expect(parse('bir yildan keyin shartnomani eslat')?.minutes).toBe(
      365 * 1440,
    );
  });
});

describe('hamkasbga eslatma', () => {
  it('ism «eslat» ga tutash bo‘lsa', () => {
    expect(
      parse('Umidga ertaga soat 9 da eslat: hisobot topshirsin')?.person,
    ).toEqual({ name: 'Umid', note: 'hisobot topshirsin', strict: true });
    expect(
      parse('Umid Qodirovga har kuni soat 18 da eslat: kassani yopsin'),
    ).toMatchObject({
      repeat: 'daily',
      person: { name: 'Umid Qodirov', note: 'kassani yopsin' },
    });
  });

  it('ish ichidagi ism va «menga» — o‘ziga', () => {
    for (const q of [
      'ertaga soat 9 da Sardorga qo‘ng‘iroq qilishni eslat',
      'menga ertaga soat 9 da eslat: hisobot',
      'ertaga soat 9 da hisobotni eslat',
    ]) {
      expect(parse(q)?.person).toBeUndefined();
    }
  });
});

describe('eslatmani surish', () => {
  it.each([
    ['eslatmani 1 soatga sur', 60],
    ['eslatmani yarim soatga kechiktir', 30],
    ['hisobot eslatmasini 2 kunga sur', 2880],
    ['эслатмани 30 дақиқага сур', 30],
    ['отложи напоминание на 2 часа', 120],
    ['eslatmani ertaga soat 10 ga sur', null],
  ])('«%s» → %s', (q, min) => {
    expect(isMoveRequest(q)).toBe(true);
    expect(moveMinutes(q)).toBe(min);
  });

  it('o‘chirish va yangi eslatma — surish emas', () => {
    expect(isMoveRequest('eslatmani bekor qil')).toBe(false);
    expect(isMoveRequest('ertaga surnay olishni eslat')).toBe(false);
  });
});

describe('buyurtma aytilgan bosqichga yetganda', () => {
  it.each([
    ['№ 12 tayyor bo‘lganda menga ayt', S.PACKAGED],
    ['№ 12 tayyor bo‘lsa eslat', S.PACKAGED],
    ['12-buyurtma yuvib bo‘linganda xabar ber', S.WASHED],
    ['№ 12 yetkazilganda xabar ber', S.COMPLETED],
    ['№ 12 yo‘lga chiqqanda ayt', S.OUT_FOR_DELIVERY],
    ['№ 12 tsexga kelganda bildir', S.PENDING_INTAKE],
    ['№ 12 тайёр бўлганда айт', S.PACKAGED],
    ['сообщи, когда заказ 12 будет готов', S.PACKAGED],
    ['№ 12 to‘lansa menga ayt', 'paid'],
    ['№ 12 puli to‘langanda xabar ber', 'paid'],
    ['№ 12 qarzini to‘lasa ayt', 'paid'],
    ['№ 12 тўланса айт', 'paid'],
    ['сообщи, когда заказ 12 оплатят', 'paid'],
  ])('«%s» → %s', (q, target) => {
    expect(parseReach(q)).toBe(target);
    expect(isActionRequest(q)).toBe(true);
    expect(parseWatchRequest(q).kind).toBe('reaches');
    // «To'lansa» — pul yozish buyrug'i emas.
    expect(directCommandOf(q, [])).toBeNull();
  });

  it.each([
    '№ 12 qachon tayyor bo‘ladi',
    '№ 12 to‘lanmasa ayt',
    '№ 12 to‘langanmi',
    '№ 12 uchun 200 000 to‘landi',
    '№ 12 tayyor bo‘lmasa xabar ber',
    '№ 12 30 daqiqa tursa xabar ber',
    '№ 12 holati o‘zgarsa xabar ber',
    'tayyor buyurtmalarni ayt',
  ])('«%s» — bu shart emas', (q) => {
    expect(parseReach(q)).toBeNull();
  });

  it('bosqichni sakrab o‘tgan buyurtma ham yetgan', () => {
    expect(hasReached(S.PACKAGED, S.READY_FOR_DELIVERY)).toBe(true);
    expect(hasReached(S.PACKAGED, S.WASHING)).toBe(false);
  });
});
