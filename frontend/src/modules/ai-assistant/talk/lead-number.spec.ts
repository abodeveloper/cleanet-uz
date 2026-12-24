import { describe, expect, it } from 'vitest';
import { leadNumber } from './lead-number';

describe('kartadagi katta raqam', () => {
  it('bitta qalin raqam: sarlavha, qiymat, davomi', () => {
    expect(
      leadNumber("Bugungi tushum — **12 450 000 so'm**, 18 ta buyurtmadan.\n\n- naqd 7 mln"),
    ).toEqual({
      label: 'Bugungi tushum',
      value: "12 450 000 so'm",
      rest: '18 ta buyurtmadan.\n\n- naqd 7 mln',
    });
    expect(leadNumber('Bugun **46 ta** gilam yuvildi.')).toEqual({
      label: 'Bugun',
      value: '46 ta',
      rest: 'gilam yuvildi.',
    });
  });

  it('bir nechta raqam — qaysi biri asosiyligi hal qilinmaydi', () => {
    expect(
      leadNumber('Tsexda **10 ta** yuvish navbatida, **5 ta** yuvilmoqda'),
    ).toBeNull();
    expect(leadNumber('Tushum yo‘q — **0 so‘m**, **0 ta to‘lov**.')).toBeNull();
  });

  it('raqamsiz, ro‘yxat, uzun yoki buyurtma raqami — oddiy matn', () => {
    expect(leadNumber('Kechikkan buyurtma **yo‘q**.')).toBeNull();
    expect(leadNumber('- Navbat: **10 ta**')).toBeNull();
    expect(leadNumber('Buyurtma **№ 12** yuvilyapti')).toBeNull();
    expect(leadNumber('**12 ta** gilam')).toBeNull();
    expect(leadNumber('2025 yilda **12 ta** edi')).toBeNull();
    expect(leadNumber('')).toBeNull();
  });
});
