import { describe, expect, it } from 'vitest';
import { paydayReasons, paydayToday } from './payday-reason';
import type { PaydayPart } from './types';

/**
 * «Maosh berish» qatori — sabab ODDIY gap bilan, davrning boshi ham,
 * oxiri ham. Foydalanuvchi «Oylik · 31 avgustgacha» chiplarini ko'rib
 * «bugun oylik beryapmizmi yoki ish haqimi?» deb chalkashgan.
 */
const part = (over: Partial<PaydayPart>): PaydayPart => ({
  kind: 'work',
  rhythm: 'weekly',
  due: true,
  overdue: false,
  missedDay: null,
  // Shanba 26-sentabr to'lovi: hafta dushanba–yakshanba → 14–20 sentabr.
  periodEnd: '2026-09-20',
  ...over,
});
const schedule = { weekday: 6, dayOfMonth: 5 };

describe('paydayReasons', () => {
  it('odatiy hafta — 7 kunlik oraliq', () => {
    expect(paydayReasons([part({})])).toEqual([
      { type: 'range', what: 'work', from: '2026-09-14', to: '2026-09-20', weeks: 1, overdue: false },
    ]);
  });

  it('ikki to‘lov kuni o‘tkazilgan — boshi birinchi o‘tkazilgan davr, 3 hafta', () => {
    const r = paydayReasons([
      part({ overdue: true, missedCount: 2, firstMissedDay: '2026-09-12', sinceKnown: true }),
    ]);
    // 12-sentabr to'lovi 31-avgust–6-sentabr haftasi uchun edi.
    expect(r[0]).toMatchObject({ from: '2026-08-31', to: '2026-09-20', weeks: 3, overdue: true });
  });

  it('hech qachon olmagan ish haqi — boshi noma’lum («… gacha»)', () => {
    const r = paydayReasons([part({ overdue: true, sinceKnown: false, firstMissedDay: '2026-09-19' })]);
    expect(r[0]).toMatchObject({ from: null, weeks: 1 });
  });

  it('kechikkan oylik — oy nomi; kunlik + ish — bitta sabab', () => {
    expect(
      paydayReasons([
        part({ kind: 'base', rhythm: 'monthly', wage: 'monthly', due: false, overdue: true, periodEnd: '2026-08-31', missedCount: 1, firstMissedDay: '2026-09-05' }),
      ])[0],
    ).toMatchObject({ type: 'month', what: 'salary', fromMonth: '2026-08', toMonth: '2026-08' });
    const merged = paydayReasons([
      part({ kind: 'base', wage: 'daily' }),
      part({}),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ what: 'dailyWork' });
  });

  it('faqat kunlik — «ishlagan kunlari»', () => {
    expect(paydayReasons([part({ kind: 'base', rhythm: 'daily', wage: 'daily', periodEnd: null })])[0]).toEqual({
      type: 'daily',
      overdue: false,
    });
  });
});

describe('paydayToday — ish haqi va oylik ALOHIDA', () => {
  it('shanba to‘lov kuni: ish haqi bugun, oylik emas', () => {
    const r = paydayToday('2026-09-26', 'weekly', schedule);
    // Hafta dushanba–yakshanba: shanba o'tgan 14–20 sentabrni to'laydi.
    expect(r.work).toEqual({ kind: 'today', from: '2026-09-14', to: '2026-09-20', next: '2026-10-03', monthly: false });
    expect(r.salary).toEqual({ kind: 'notToday', next: '2026-10-05', month: '2026-09' });
  });
  it('5-sana: oylik bugun (o‘tgan oy uchun)', () => {
    expect(paydayToday('2026-10-05', 'weekly', schedule).salary).toEqual({ kind: 'today', month: '2026-09' });
  });
});
