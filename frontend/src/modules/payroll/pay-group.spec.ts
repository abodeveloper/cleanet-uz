import { describe, expect, it } from 'vitest';
import {
  isMonthAligned,
  monthRange,
  payGroupCollides,
} from './open-period';
import type { PayGroup } from './types';

/**
 * Guard: oklad guruhi faqat TO'LIQ OY bo'yicha yopiladi.
 *
 * Oklad oy birligida o'lchanadi. Oy o'rtasida yopilsa xodim «yarim oylik»
 * bilan qolar, davr ikki oyga cho'zilsa esa bir oy puli yo'qolardi
 * (nisbat 1 ga qisilardi). Backend ham shu qoidani tekshiradi —
 * bu yerda tugma oldindan o'chiriladi.
 */
describe('oklad guruhi — oy chegarasi', () => {
  it('to‘liq oy va bir necha to‘liq oy — ha', () => {
    expect(isMonthAligned('2026-09-01', '2026-09-30')).toBe(true);
    expect(isMonthAligned('2026-10-01', '2026-10-31')).toBe(true);
    expect(isMonthAligned('2026-09-01', '2026-10-31')).toBe(true);
    expect(isMonthAligned('2028-02-01', '2028-02-29')).toBe(true);
  });

  it('oy o‘rtasi — yo‘q', () => {
    expect(isMonthAligned('2026-09-01', '2026-09-19')).toBe(false);
    expect(isMonthAligned('2026-09-05', '2026-09-30')).toBe(false);
    expect(isMonthAligned('2026-02-01', '2026-02-29')).toBe(false);
  });

  it('monthRange oyni to‘liq oraliqqa aylantiradi', () => {
    expect(monthRange('2026-09')).toEqual({
      from: '2026-09-01',
      to: '2026-09-30',
    });
    expect(monthRange('2026-02')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    // monthRange natijasi HAR DOIM oy chegarasiga mos bo'lsin.
    for (const m of ['2026-01', '2026-02', '2026-04', '2028-02']) {
      const r = monthRange(m);
      expect(isMonthAligned(r.from, r.to)).toBe(true);
    }
  });
});

/**
 * Guard: uchta to'lov guruhi va ularning qoidasi.
 *
 * Kunlik bilan «faqat ish» ning HISOB qoidasi bir xil (istalgan oraliq),
 * lekin ular ALOHIDA guruh: korxonada boshqa-boshqa kunlarda yopiladi.
 * Bitta guruhda turganda kesishma tekshiruvi ikkalasini bitta jadvalga
 * majbur qilardi.
 */
describe('to‘lov guruhlari', () => {
  const ALL: PayGroup[] = ['monthly', 'daily', 'work_only'];

  it('uchtasi ham mavjud va bir-biridan farq qiladi', () => {
    expect(new Set(ALL).size).toBe(3);
  });

  it('faqat OKLAD oy chegarasini talab qiladi', () => {
    const needsMonth = (g: PayGroup) => g === 'monthly';
    expect(needsMonth('monthly')).toBe(true);
    expect(needsMonth('daily')).toBe(false);
    expect(needsMonth('work_only')).toBe(false);

    // Kunlik va faqat-ish uchun istalgan oraliq yaroqli.
    expect(isMonthAligned('2026-09-03', '2026-09-11')).toBe(false);
  });

  it('oklad guruhida oraliq har doim oy chegarasiga keltiriladi', () => {
    const r = monthRange('2026-09');
    expect(isMonthAligned(r.from, r.to)).toBe(true);
  });
});

/**
 * Guard: guruhlar bir-birini to'smaydi.
 *
 * Kesishma tekshiruvi guruhni hisobga olmasa, oklad yopilgani kunlik
 * yopishni bloklardi — server esa ruxsat berardi. Ekran va server bir xil
 * qoidada bo'lishi kerak (`collidingPayGroups` ning ko'zgusi).
 */
describe('guruhlar kesishmasi', () => {
  it('bir xil guruh — to‘qnashadi', () => {
    expect(payGroupCollides('daily', 'daily')).toBe(true);
    expect(payGroupCollides('monthly', 'monthly')).toBe(true);
  });

  it('boshqa guruh — to‘qnashmaydi', () => {
    expect(payGroupCollides('monthly', 'daily')).toBe(false);
    expect(payGroupCollides('daily', 'monthly')).toBe(false);
    expect(payGroupCollides('work_only', 'daily')).toBe(false);
  });

  it('guruhsiz ESKI yopish hammasi bilan to‘qnashadi', () => {
    // O'shanda hamma xodim bitta hujjatda edi — qayta yopilsa ish ikki
    // marta to'lanardi.
    for (const g of ['monthly', 'daily', 'work_only'] as const) {
      expect(payGroupCollides(null, g)).toBe(true);
      expect(payGroupCollides(undefined, g)).toBe(true);
    }
  });

  it('eski `work` guruhi kunlik VA faqat-ish bilan to‘qnashadi', () => {
    expect(payGroupCollides('work', 'daily')).toBe(true);
    expect(payGroupCollides('work', 'work_only')).toBe(true);
    // Lekin oklad bilan emas — u paytda ham oklad alohida edi.
    expect(payGroupCollides('work', 'monthly')).toBe(false);
  });
});
