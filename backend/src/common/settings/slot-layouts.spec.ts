import {
  isExpressSlot,
  sanitizeWarehouseLocations,
  isLinearLayout,
  isSlotLayoutConfigured,
  normalizeSlotCode,
  sanitizeExpressSlots,
  sanitizePackagingRacks,
  slotCode,
  slotCodes,
  SLOT_MAX_COLUMNS,
  SLOT_MAX_ROWS,
  type SlotLayout,
} from './slot-layouts';

const grid = (rows = 3, columns = 4): SlotLayout => ({
  mode: 'grid',
  rows,
  columns,
});
const linear = (rows = 5): SlotLayout => ({
  mode: 'linear',
  rows,
  columns: 1,
});

describe('qadoqlash javoni sxemasi', () => {
  it('default — sozlanmagan va MATRITSA (bugungi xatti-harakat)', () => {
    expect(sanitizePackagingRacks(undefined)).toEqual({
      mode: 'grid',
      rows: 0,
      columns: 0,
    });
    expect(isSlotLayoutConfigured(sanitizePackagingRacks(null))).toBe(false);
  });

  it('rejimsiz saqlangan eski yozuv matritsa deb o‘qiladi', () => {
    // `mode` kaliti sxema kiritilgunga qadar yo'q edi — u yerda faqat
    // matritsa bo'lgan, shuning uchun zaxira aynan `grid`.
    expect(sanitizePackagingRacks({ rows: 3, columns: 4 })).toEqual(grid());
  });
});

describe('matritsa javon', () => {
  it('3×4 — 12 joy, A1 dan C4 gacha', () => {
    const codes = slotCodes(grid());
    expect(codes).toHaveLength(12);
    expect(codes[0]).toBe('A1');
    expect(codes.at(-1)).toBe('C4');
    expect(slotCode(grid(), 2, 3)).toBe('C4');
  });

  it('bir o‘lcham 0 bo‘lsa sxema butunlay o‘chadi (joy bermaydi)', () => {
    expect(
      sanitizePackagingRacks({ mode: 'grid', rows: 3, columns: 0 }),
    ).toEqual({ mode: 'grid', rows: 0, columns: 0 });
  });

  it('buzuq va chegaradan oshgan qiymat tozalanadi', () => {
    expect(sanitizePackagingRacks({ rows: '3', columns: 4.9 })).toEqual(grid());
    expect(sanitizePackagingRacks({ rows: 999, columns: 999 })).toEqual(
      grid(SLOT_MAX_ROWS, SLOT_MAX_COLUMNS),
    );
    expect(sanitizePackagingRacks({ rows: -1, columns: 4 })).toEqual({
      mode: 'grid',
      rows: 0,
      columns: 0,
    });
    expect(sanitizePackagingRacks('a1')).toEqual({
      mode: 'grid',
      rows: 0,
      columns: 0,
    });
  });

  it('joy kodi katta harfga keltiriladi va sxemaga tekshiriladi', () => {
    expect(normalizeSlotCode(grid(), ' a1 ')).toBe('A1');
    expect(normalizeSlotCode(grid(), 'c4')).toBe('C4');
    expect(normalizeSlotCode(grid(), 'D1')).toBeNull();
    expect(normalizeSlotCode(grid(), 'A5')).toBeNull();
    // Eski erkin matn sxema sozlangandan keyin joy kodi hisoblanmaydi.
    expect(normalizeSlotCode(grid(), '2-qator')).toBeNull();
    // Chiziqli kod matritsada joy emas — «A» qaysi ustun ekani noma'lum.
    expect(normalizeSlotCode(grid(), 'A')).toBeNull();
  });
});

describe('chiziqli javon', () => {
  it('kodda RAQAM yo‘q — qator tushunchasi mavjud emas', () => {
    const codes = slotCodes(linear());
    expect(codes).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(slotCode(linear(), 4)).toBe('E');
    expect(isLinearLayout(linear())).toBe(true);
  });

  it('ustun soni doim 1 ga keltiriladi (mijoz boshqa son yuborsa ham)', () => {
    expect(
      sanitizePackagingRacks({ mode: 'linear', rows: 5, columns: 7 }),
    ).toEqual(linear());
    // Ustunsiz kelgan chiziqli sxema ham ishlaydi — u yerda ustun yo'q.
    expect(sanitizePackagingRacks({ mode: 'linear', rows: 5 })).toEqual(
      linear(),
    );
  });

  it('joy kodi harf bo‘lib tekshiriladi, matritsa kodi rad etiladi', () => {
    expect(normalizeSlotCode(linear(), ' b ')).toBe('B');
    expect(normalizeSlotCode(linear(), 'e')).toBe('E');
    expect(normalizeSlotCode(linear(), 'F')).toBeNull();
    // «A1» chiziqli javonda mavjud bo'lmagan o'lchamni ko'rsatadi.
    expect(normalizeSlotCode(linear(), 'A1')).toBeNull();
  });

  it('noma’lum rejim matritsaga tushadi', () => {
    expect(
      sanitizePackagingRacks({ mode: 'zigzag', rows: 3, columns: 4 }),
    ).toEqual(grid());
  });
});

describe('chiziqli + tezkor joylar (quritish va sexga qabul)', () => {
  it('HAR DOIM chiziqli — matritsa so‘ralsa ham chiziqliga keltiriladi', () => {
    // Quritish javonida qavat tushunchasi yo'q; mijoz `grid` yuborsa ham
    // saqlanadigan sxema chiziqli bo'lib qoladi.
    expect(sanitizeExpressSlots({ mode: 'grid', rows: 5, columns: 4 })).toEqual(
      { mode: 'linear', rows: 5, columns: 1, express: [] },
    );
    expect(slotCodes(sanitizeExpressSlots({ rows: 5 }))).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
    ]);
  });

  it('default — sozlanmagan (quritish joyi erkin matn bo‘lib qoladi)', () => {
    expect(sanitizeExpressSlots(undefined)).toEqual({
      mode: 'linear',
      rows: 0,
      columns: 1,
      express: [],
    });
  });

  it('tezkor belgilari tozalanadi va katta harfga keltiriladi', () => {
    const layout = sanitizeExpressSlots({
      rows: 5,
      express: [' b ', 'a', 'A', 'x', 42],
    });
    expect(layout.express).toEqual(['A', 'B']);
    expect(isExpressSlot(layout, 'a')).toBe(true);
    expect(isExpressSlot(layout, 'C')).toBe(false);
  });

  it('sxemadan tashqaridagi tezkor belgisi saqlanmaydi', () => {
    // Joylar soni kamaytirilsa «F» hech qachon ko'rinmaydi — o'lik belgi
    // qolib, sozlamada nimadir bor deb o'ylatgan bo'lardi.
    const layout = sanitizeExpressSlots({ rows: 3, express: ['A', 'F'] });
    expect(layout.express).toEqual(['A']);
  });

  it('sozlanmagan sxemada tezkor belgisi qolmaydi', () => {
    expect(sanitizeExpressSlots({ rows: 0, express: ['A'] }).express).toEqual(
      [],
    );
  });
});

describe('o‘ringa buyum turi (2026-12-12)', () => {
  it('sxemadagi kod, bir nom faqat bitta o‘rinda, bo‘sh tashlanadi', () => {
    const layout = sanitizeExpressSlots({
      rows: 3,
      kinds: {
        a: [' Parda ', ''],
        B: ['Adyol', 'parda', 'Yostiq'],
        F: ['Gilam'],
        C: 'x',
      },
    });
    expect(layout.kinds).toEqual({ A: ['Parda'], B: ['Adyol', 'Yostiq'] });
  });

  it('belgisiz sxemada kalit yo‘q', () => {
    expect(sanitizeExpressSlots({ rows: 3, kinds: {} })).not.toHaveProperty(
      'kinds',
    );
    expect(
      sanitizeExpressSlots({ rows: 0, kinds: { A: ['Parda'] } }),
    ).not.toHaveProperty('kinds');
  });
});

describe('sexdagi qabul joyi — quritish bilan bir xil model', () => {
  it('bir xil tozalash qoidasi (chiziqli + tezkor belgilari)', () => {
    // Ikkala sozlama ham `sanitizeExpressSlots` dan o'tadi: qoidalar
    // ajralib ketmasligi uchun ATAYLAB bitta funksiya.
    expect(
      sanitizeExpressSlots({ mode: 'grid', rows: 4, express: ['A'] }),
    ).toEqual({ mode: 'linear', rows: 4, columns: 1, express: ['A'] });
  });
});

describe('ombor joylari — chiziqli, tezkor belgisisiz', () => {
  it('chiziqliga keltiriladi va tezkor belgisi saqlanmaydi', () => {
    // Omborda buyum ish tugagach yotadi — u yerda tezlik tushunchasi
    // qolmagan, shuning uchun `express` kaliti umuman o'qilmaydi.
    expect(
      sanitizeWarehouseLocations({ mode: 'grid', rows: 8, express: ['A'] }),
    ).toEqual({ mode: 'linear', rows: 8, columns: 1 });
  });

  it('default — sozlanmagan (ombor joyi erkin matn bo‘lib qoladi)', () => {
    expect(sanitizeWarehouseLocations(undefined)).toEqual({
      mode: 'linear',
      rows: 0,
      columns: 1,
    });
  });
});

describe('joy nomlari — korxona o‘zi beradi (A, B o‘rniga)', () => {
  const named = sanitizeExpressSlots({
    rows: 4,
    names: ['Chap devor', '', '  hovli  ', 'chap DEVOR', 'ortiqcha'],
    express: ['chap devor', 'b'],
  });

  it('nom joy tartibida, bo‘shi harfi bilan; takror va ortig‘i tashlanadi', () => {
    expect(slotCodes(named)).toEqual(['Chap devor', 'B', 'hovli', 'D']);
    expect(named.names).toHaveLength(4);
  });

  it('tezkor belgisi va kiritish registrga qaramaydi', () => {
    expect(named.express).toEqual(['B', 'Chap devor']);
    expect(isExpressSlot(named, 'CHAP DEVOR')).toBe(true);
    expect(normalizeSlotCode(named, ' HOVLI ')).toBe('hovli');
    expect(normalizeSlotCode(named, 'b')).toBe('B');
    // Nomlangan joyning eski harfi endi u emas.
    expect(normalizeSlotCode(named, 'A')).toBeNull();
  });

  it('harfi bilan bir xil yoki boshqa joy harfini egallagan nom — bo‘sh', () => {
    const layout = sanitizePackagingRacks({
      mode: 'linear',
      rows: 3,
      columns: 1,
      names: ['a', 'A', 'Uzun nom juda uzun chiqdi'],
    });
    expect(slotCodes(layout)).toEqual(['A', 'B', 'Uzun nom jud']);
  });

  it('hammasi bo‘sh — `names` saqlanmaydi', () => {
    expect(
      sanitizePackagingRacks({ rows: 2, columns: 2, names: ['', 'A2'] }),
    ).toEqual({ mode: 'grid', rows: 2, columns: 2 });
  });
});
