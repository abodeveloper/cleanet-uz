import { describe, expect, it } from 'vitest';
import { nextOpenPeriod, periodEndFor, suggestOpenPeriod } from './open-period';
import type { PayrollListItem } from './types';

/**
 * Guard: yopish ekranidagi ODATIY oraliq.
 *
 * Ilgari u har doim «oy boshi → bugun» edi va faqat yopilgan davr bilan
 * KESISHGANDA to'g'rilanardi. Ya'ni yarim oyni yopgan odam keyingi safar
 * yana allaqachon to'langan kunlarni o'z ichiga olgan oraliqni ko'rardi.
 */
const NOW = new Date(2026, 8, 19); // 19-sentabr 2026 (mahalliy)

function closed(from: string, to: string, scope: 'period' | 'worker' = 'period'): PayrollListItem {
  return {
    status: 'finalized',
    scope,
    periodFrom: `${from}T00:00:00.000Z`,
    periodTo: `${to}T00:00:00.000Z`,
  } as unknown as PayrollListItem;
}

describe('suggestOpenPeriod', () => {
  it('hech narsa yopilmagan — oy boshidan bugungacha', () => {
    expect(suggestOpenPeriod([], NOW)).toEqual({
      from: '2026-09-01',
      to: '2026-09-19',
    });
  });

  it('yarim oy yopilgan — ertasidan bugungacha', () => {
    expect(suggestOpenPeriod([closed('2026-09-01', '2026-09-10')], NOW)).toEqual(
      { from: '2026-09-11', to: '2026-09-19' },
    );
  });

  it('o‘tgan oyning quyrug‘i — O‘SHA oy oxirigacha, sentabrga qo‘shilmaydi', () => {
    expect(suggestOpenPeriod([closed('2026-08-01', '2026-08-24')], NOW)).toEqual(
      { from: '2026-08-25', to: '2026-08-31' },
    );
  });

  it('bugungacha hammasi yopilgan — null', () => {
    expect(suggestOpenPeriod([closed('2026-09-01', '2026-09-19')], NOW)).toBeNull();
  });

  it('hammasi yopilganda sana ESKI oraliqda qolmaydi — ertangi kunga suriladi', () => {
    // «1–19 ni yopdim, yana 1–19 turibdi» — aynan shu holat.
    const next = nextOpenPeriod([closed('2026-09-01', '2026-09-19')], NOW);
    expect(next).toEqual({ from: '2026-09-20', to: '2026-09-20', open: false });
    expect(next.from).not.toBe('2026-09-01');
  });

  it('ochiq oraliq bo‘lsa open = true', () => {
    expect(nextOpenPeriod([closed('2026-09-01', '2026-09-10')], NOW)).toEqual({
      from: '2026-09-11',
      to: '2026-09-19',
      open: true,
    });
  });

  it('yakka yopish kalendarni band qilmaydi', () => {
    const rows = [closed('2026-09-01', '2026-09-10', 'worker')];
    expect(suggestOpenPeriod(rows, NOW)).toEqual({
      from: '2026-09-01',
      to: '2026-09-19',
    });
  });

  it('eng OXIRGI yopilgan davr olinadi (tartibsiz ro‘yxatda ham)', () => {
    const rows = [
      closed('2026-09-06', '2026-09-10'),
      closed('2026-09-01', '2026-09-05'),
    ];
    expect(suggestOpenPeriod(rows, NOW)?.from).toBe('2026-09-11');
  });
});

describe('periodEndFor — kelajak kun tanlanmaydi', () => {
  it('joriy oyda oxiri BUGUN (oy oxiri emas)', () => {
    // Kelajak kunni yopish o'sha kunlarni «qamralgan» qilib qo'yadi va
    // keyin tushgan ish kunlik asosiy haqqa kirmay qoladi.
    expect(periodEndFor('2026-09-11', NOW)).toBe('2026-09-19');
    expect(periodEndFor('2026-09-11', NOW)).not.toBe('2026-09-30');
  });

  it('o‘tgan oyda oxiri — o‘sha oyning oxirgi kuni', () => {
    expect(periodEndFor('2026-08-25', NOW)).toBe('2026-08-31');
    expect(periodEndFor('2026-02-01', new Date(2026, 8, 19))).toBe('2026-02-28');
  });
});
