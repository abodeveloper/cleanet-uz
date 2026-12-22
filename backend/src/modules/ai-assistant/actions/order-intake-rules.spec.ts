import { parseWindow } from './action-when';
import {
  allPhones,
  brokenPhoneOf,
  detailsFromModel,
  grounded,
  isSkipAnswer,
  lostNumbers,
  mergeDetails,
  ruleDetails,
  unknownFields,
} from './order-intake-rules';

// 2026-12-22 13:00 Toshkent, seshanba.
const NOW = new Date('2026-12-22T08:00:00Z');
const win = (m: string, allowNow = false) => {
  const { window: w, past } = parseWindow(m, NOW, allowNow);
  return w
    ? [w.kind, w.at.toISOString(), w.end?.toISOString() ?? null]
    : past
      ? 'past'
      : null;
};

describe('aytilgan vaqt → oraliq', () => {
  it.each([
    ['ertaga ertalab', 'range', '2026-12-23T04:00', '2026-12-23T08:00'],
    ['ertaga 14 dan 17 gacha', 'range', '2026-12-23T09:00', '2026-12-23T12:00'],
    ['indinga soat 11 da', 'exact', '2026-12-24T06:00', null],
    ['ertadan keyin', 'day', '2026-12-23T19:00', '2026-12-24T18:59'],
    [
      'juma kuni 14:00 dan 16:00 gacha',
      'range',
      '2026-12-25T09:00',
      '2026-12-25T11:00',
    ],
    ['ertaga 18 gacha', 'until', '2026-12-22T19:00', '2026-12-23T13:00'],
    ['завтра после 15', 'range', '2026-12-23T10:00', '2026-12-23T16:00'],
    // «Soat» so'zisiz — kun so'zidan keyin.
    ['ertaga 10 da', 'exact', '2026-12-23T05:00', null],
    ['ertaga 5 da', 'exact', '2026-12-23T12:00', null],
    ['24-dekabr 16:30', 'exact', '2026-12-24T11:30', null],
  ])('%s', (m, kind, at, end) => {
    const w = win(m) as [string, string, string | null];
    expect(w[0]).toBe(kind);
    expect(w[1].slice(0, 16)).toBe(at);
    expect(w[2]?.slice(0, 16) ?? null).toBe(end);
  });

  it('o‘tgan vaqt, yo‘q sana va manzildagi raqam', () => {
    expect(win('bugun soat 7:00 da')).toBe('past');
    expect(win('31-fevral kuni')).toBe('past');
    expect(win('Chilonzor 10 da turadi')).toBeNull();
    expect(win('hozir')).toBeNull();
    expect(win('hozir', true)).not.toBeNull();
  });
});

describe('xodim gapidan tafsilot', () => {
  it('model bo‘lagi faqat xodimning so‘zidan', () => {
    const said =
      'sergeli 5 mavze 12 uyda turadi, 3 ta gilam, tezkor buyurtma och, o‘lchamini bilmayman';
    expect(grounded('Sergeli 5-mavze, 12-uy', said)).toBe(
      'Sergeli 5-mavze, 12-uy',
    );
    expect(grounded('Sergeli 5-mavze, 14-uy', said)).toBeNull();
    expect(grounded('Toshkent, Sergeli 5', said)).toBeNull();
    const d = detailsFromModel(
      {
        name: '',
        items: '3 ta gilam',
        address: 'Chilonzor',
        when: 'ertaga',
        note: 'tezkor buyurtma och, o‘lchamini bilmayman',
      },
      said,
      NOW,
    );
    expect(d).toMatchObject({
      items: '3 ta gilam',
      address: null,
      window: null,
      note: null,
    });
  });

  it('modelsiz: bo‘laklar o‘z joyiga', () => {
    const d = ruleDetails(
      'sergeli 5 mavze 12 uyda turadi, 3 ta gilam bor ekan, ertaga ertalab kelib olib ketsin, it bor ehtiyot bo‘ling',
      { now: NOW },
    );
    expect(d).toMatchObject({
      address: 'sergeli 5 mavze 12 uyda',
      items: '3 ta gilam',
      note: 'it bor ehtiyot bo‘ling',
      window: { kind: 'range' },
    });
    // Manzil so'ralganda tanilmagan bo'lak ham manzil.
    expect(
      ruleDetails('Chilonzor 9', { placeAsked: true, now: NOW }).address,
    ).toBe('Chilonzor 9');
  });

  it('keyingi javob oldingisini almashtiradi', () => {
    const d = mergeDetails([
      ruleDetails('manzili Beruniy ko‘chasi 8, ertaga', { now: NOW }),
      ruleDetails('manzili Beruniy ko‘chasi 18', { now: NOW }),
    ]);
    expect(d.address).toBe('Beruniy ko‘chasi 18');
    expect(d.window?.kind).toBe('day');
    expect(lostNumbers('Beruniy 18, 45-xonadon', d)).toBe(true);
    expect(lostNumbers('Beruniy 18', d)).toBe(false);
  });

  it('nimani bilmasligi: hajm — odatiy, manzil — faqat manzil', () => {
    expect(isSkipAnswer('bilmayman')).toBe(true);
    expect(isSkipAnswer('Билмайман')).toBe(true);
    expect(isSkipAnswer('4 ta gilam lekin o‘lchamini bilmayman')).toBe(false);
    expect([...unknownFields('gilam o‘lchamini bilmayman')]).toEqual([]);
    expect([...unknownFields('Lola opa, manzilini aytmadi')]).toEqual([
      'address',
    ]);
    expect([...unknownFields('manzili va vaqtini bilmayman')]).toEqual([
      'address',
      'time',
    ]);
    expect([...unknownFields('bilmayman')]).toEqual(['all']);
  });

  it('telefon: bir nechta va xato terilgani', () => {
    expect(allPhones('901113355 va 90 111 33 66 raqamlari')).toEqual([
      '+998901113355',
      '+998901113366',
    ]);
    expect(brokenPhoneOf('90 111 22 6 ga buyurtma och')).toBe('90 111 22 6');
    expect(brokenPhoneOf('901112233 ga buyurtma och')).toBeNull();
    expect(brokenPhoneOf('1 500 000 so‘m')).toBeNull();
  });
});
