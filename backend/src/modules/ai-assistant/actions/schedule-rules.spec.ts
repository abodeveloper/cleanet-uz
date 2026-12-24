import { isActionRequest } from './assistant-actions';
import { legOf, legWord, parseReschedule } from './schedule-rules';

/** Payshanba, Toshkent 12:00. */
const now = new Date('2026-12-24T07:00:00Z');
const at = (iso: string) => new Date(`${iso}+05:00`);

describe('buyurtma vaqtini ko‘chirish', () => {
  it.each([
    ['№ 12 ni ertaga soat 15 ga ko‘chir', 'exact', '2026-12-25T15:00:00', null],
    ['№ 12 ni ertaga 15 ga ko‘chir', 'exact', '2026-12-25T15:00:00', null],
    [
      '12-buyurtma vaqtini dushanba soat 10:30 ga o‘zgartir',
      'exact',
      '2026-12-28T10:30:00',
      null,
    ],
    [
      '№ 12 yetkazishini ertaga 14 dan 17 gacha qilib ko‘chir',
      'range',
      '2026-12-25T14:00:00',
      '2026-12-25T17:00:00',
    ],
    [
      '№ 12 ni 28-dekabrga ko‘chir',
      'day',
      '2026-12-28T00:00:00',
      '2026-12-28T23:59:59.999',
    ],
    ['№ 12 ни эртага соат 15 га кўчир', 'exact', '2026-12-25T15:00:00', null],
    [
      'перенеси заказ 12 на завтра в 15:00',
      'exact',
      '2026-12-25T15:00:00',
      null,
    ],
  ])('«%s»', (q, kind, from, end) => {
    const r = parseReschedule(q, now);
    expect(r?.window).toEqual({
      kind,
      at: at(from),
      end: end ? at(end) : null,
    });
    expect(isActionRequest(q)).toBe(true);
  });

  it('raqam vaqt deb o‘qilmaydi; vaqtsiz va o‘tgan sana ajratiladi', () => {
    expect(parseReschedule('№ 12 ni ko‘chir', now)).toEqual({
      window: null,
      past: false,
      leg: null,
    });
    expect(parseReschedule('№ 12 ni bugun soat 9 ga ko‘chir', now)?.past).toBe(
      true,
    );
  });

  it.each([
    'ertaga soat 15 da № 12 ni ko‘chirishni eslat',
    '№ 12 izohiga yoz: ertaga ko‘chirildi',
    '№ 12 ni shoshilinchga o‘tkaz',
    'Kamolaga ertaga soat 11 ga qo‘ng‘iroq qo‘y',
    '№ 12 qachon tayyor bo‘ladi',
  ])('«%s» — ko‘chirish emas', (q) => {
    expect(parseReschedule(q, now)).toBeNull();
  });

  it('bosqich so‘zdan', () => {
    expect(legWord('№ 12 yetkazishini ko‘chir')).toBe('delivery');
    expect(legWord('№ 12 olib ketishni ko‘chir')).toBe('pickup');
    expect(legWord('№ 12 ni ko‘chir')).toBeNull();
  });
});

describe('buyurtma qaysi bosqichni kutyapti', () => {
  const o = (status: string, fulfillmentMode = 'workshop') => ({
    status,
    fulfillmentMode,
  });
  it('holatdan', () => {
    expect(legOf(o('pending'), null)).toBe('pickup');
    expect(legOf(o('in_storage'), null)).toBe('delivery');
    expect(legOf(o('pending', 'on_site'), null)).toBe('visit');
  });
  it('bo‘lmaydigan holat — sababi bilan', () => {
    for (const x of [
      legOf(o('washing'), null),
      legOf(o('pending'), 'delivery'),
      legOf(o('in_storage'), 'pickup'),
      legOf(o('out_for_delivery'), 'delivery'),
      legOf(o('completed'), null),
      legOf(o('washing', 'on_site'), null),
    ]) {
      expect(typeof x).toBe('object');
    }
  });
});
