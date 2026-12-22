import { OrderFulfillmentMode, OrderType } from '../enums';
import { resolveAllTimings } from '../settings/timing-rules';
import { businessDateKey, businessHour } from './business-time.util';
import {
  computePromisedAt,
  leadDaysFor,
  originalPromiseAfterEdit,
} from './promise-deadline.util';

/**
 * Va'da muddati mijozga aytiladigan sana — shuning uchun u qayerdan
 * sanalishini test qotirib qo'yadi. Asosiy qoida: sanoq buyum QO'LGA TEKKAN
 * kundan ketadi, buyurtma yaratilgan kundan emas.
 */
describe('tayyor bo‘lish muddati', () => {
  const timings = resolveAllTimings(null); // standart 3 kun, tezkor 1, soat 18

  it('standart buyurtma — qabul kunidan 3 kun keyin', () => {
    const promised = computePromisedAt(
      {
        orderType: OrderType.STANDARD,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: new Date('2026-03-02T06:00:00.000Z'),
      },
      timings,
    );
    expect(businessDateKey(promised!)).toBe('2026-03-05');
    expect(businessHour(promised!)).toBe(18);
  });

  it('tezkor buyurtma — bir kun', () => {
    const promised = computePromisedAt(
      {
        orderType: OrderType.EXPRESS,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: new Date('2026-03-02T06:00:00.000Z'),
      },
      timings,
    );
    expect(businessDateKey(promised!)).toBe('2026-03-03');
  });

  it('sanoq buyum olingan kundan ketadi', () => {
    // Telefonda 1-mart yozilgan, haydovchi 4-martda olib kelgan.
    const promised = computePromisedAt(
      {
        orderType: OrderType.STANDARD,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: new Date('2026-03-04T06:00:00.000Z'),
      },
      timings,
    );
    expect(businessDateKey(promised!)).toBe('2026-03-07');
  });

  it('buyum hali olinmagan bo‘lsa MUDDAT YO‘Q', () => {
    // Haydovchi qachon boradi — noma'lum. Taxminiy sana mijozga berilgan
    // soxta va'daga aylanadi va buyurtma «kechikkan» bo'lib ko'rinadi.
    expect(
      computePromisedAt(
        {
          orderType: OrderType.STANDARD,
          fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        },
        timings,
      ),
    ).toBeNull();
  });

  it('joyida yuvishda va’da — tashrif vaqti (kun qo‘shilmaydi)', () => {
    const visit = new Date('2026-03-02T05:30:00.000Z');
    const promised = computePromisedAt(
      {
        orderType: null,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        onSiteScheduledAt: visit,
      },
      timings,
    );
    expect(promised?.toISOString()).toBe(visit.toISOString());
  });

  it('joyida yuvishda tur MUDDATGA TA’SIR QILMAYDI', () => {
    // Tur u yerda umuman yo'q, lekin eski yozuvda qolib ketgan bo'lishi
    // mumkin. «Tezkor» bo'lgani uchun muddat bir kunga qisqarib qolsa
    // mijozga aytilgan tashrif vaqti bilan mos kelmay qolardi.
    const visit = new Date('2026-03-02T05:30:00.000Z');
    const base = {
      fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      onSiteScheduledAt: visit,
      // Sanoq nuqtasi bor bo'lsa ham sex qoidasiga o'tib ketmasin.
      pickedUpAt: new Date('2026-03-02T05:00:00.000Z'),
    };
    for (const orderType of [null, OrderType.STANDARD, OrderType.EXPRESS]) {
      const promised = computePromisedAt({ ...base, orderType }, timings);
      expect(promised?.toISOString()).toBe(visit.toISOString());
    }
  });

  it('joyida yuvishda tashrif belgilanmagan bo‘lsa MUDDAT YO‘Q', () => {
    expect(
      computePromisedAt(
        {
          orderType: null,
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
          pickedUpAt: new Date('2026-03-02T06:00:00.000Z'),
        },
        timings,
      ),
    ).toBeNull();
  });

  it('turi yo‘q sex buyurtmasi standart kun soni bilan hisoblanadi', () => {
    // Eski yozuvlar (tur yozilmagan) — standart, hech qachon tezkor emas.
    const promised = computePromisedAt(
      {
        orderType: null,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: new Date('2026-03-02T06:00:00.000Z'),
      },
      timings,
    );
    expect(businessDateKey(promised!)).toBe('2026-03-05');
  });

  it('tezkor standartdan uzoq bo‘lolmaydi (buzilgan sozlamada ham)', () => {
    const broken = { ...timings, standard_lead_days: 1, express_lead_days: 4 };
    expect(leadDaysFor(OrderType.EXPRESS, broken)).toBe(1);
  });

  /*
   * Muddat TUG'ILISHIDANOQ o'tib ketmasin: «o'sha kuni 18:00» sozlamasida
   * 19:00 da olingan gilam darrov «kechikkan» bo'lardi.
   */
  it('o‘sha kuni sozlamasida kech olingan gilam — ertangi soatga', () => {
    const sameDay = resolveAllTimings({ express_lead_days: 0 });
    const promised = computePromisedAt(
      {
        orderType: OrderType.EXPRESS,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: new Date('2026-03-02T14:00:00.000Z'), // 19:00 Toshkent
      },
      sameDay,
    );
    expect(businessDateKey(promised!)).toBe('2026-03-03');
    expect(businessHour(promised!)).toBe(18);
  });

  it('o‘sha kuni sozlamasida ertalab olingan gilam — o‘sha kuni', () => {
    const sameDay = resolveAllTimings({ express_lead_days: 0 });
    const promised = computePromisedAt(
      {
        orderType: OrderType.EXPRESS,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: new Date('2026-03-02T04:00:00.000Z'), // 09:00
      },
      sameDay,
    );
    expect(businessDateKey(promised!)).toBe('2026-03-02');
  });
});

describe('ko‘chirilgan muddatning birinchisi', () => {
  const day = (d: number) => new Date(`2026-03-0${d}T13:00:00.000Z`);

  it('keyinga surilsa saqlanadi va ikkinchi surishda ham birinchisi qoladi', () => {
    expect(originalPromiseAfterEdit({ promisedAt: day(2) }, day(4))).toEqual(
      day(2),
    );
    expect(
      originalPromiseAfterEdit(
        { promisedAt: day(4), originalPromisedAt: day(2) },
        day(6),
      ),
    ).toEqual(day(2));
  });

  it('oldinga surilsa, birinchisiga qaytarilsa, tur almashsa — ko‘chirilmagan', () => {
    expect(originalPromiseAfterEdit({ promisedAt: day(4) }, day(2))).toBeNull();
    expect(
      originalPromiseAfterEdit(
        { promisedAt: day(4), originalPromisedAt: day(2) },
        day(2),
      ),
    ).toBeNull();
    expect(
      originalPromiseAfterEdit({ promisedAt: day(2) }, day(4), true),
    ).toBeNull();
  });

  it('birinchi marta qo‘yilishi va avtomatikka qaytarish — ko‘chirish emas', () => {
    expect(originalPromiseAfterEdit({ promisedAt: null }, day(4))).toBeNull();
    expect(originalPromiseAfterEdit({ promisedAt: day(2) }, null)).toBeNull();
  });
});
