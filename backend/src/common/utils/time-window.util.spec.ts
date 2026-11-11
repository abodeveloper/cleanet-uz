import { BadRequestException } from '@nestjs/common';
import {
  assertWindowNotPast,
  EXACT_TIME_GRACE_MINUTES,
  normalizeTimeWindow,
  routeDayOf,
  leavesTodayRoute,
  orderWindow,
  reminderAnchor,
  timeWindowLabel,
  windowDeadline,
  windowDeadlineSql,
} from './time-window.util';

// 2026-10-28 (Toshkent) — UTC+5.
const at = (hhmm: string, day = '2026-10-28') =>
  new Date(`${day}T${hhmm}:00+05:00`);
const NOW = at('09:00');

describe('kelishilgan vaqt oralig‘i', () => {
  it('eski mijoz faqat boshini yuboradi — aniq vaqt', () => {
    const w = normalizeTimeWindow({ at: at('14:00').toISOString() });
    expect(w).toEqual({ at: at('14:00'), end: null, kind: 'exact' });
  });

  it('«kun davomida» chegaralarini server o‘zi qo‘yadi', () => {
    const w = normalizeTimeWindow({ at: at('15:37'), kind: 'day' });
    expect(w.at).toEqual(at('00:00'));
    expect(w.end!.getTime()).toBeGreaterThan(at('23:59').getTime());
    expect(w.end!.getTime()).toBeLessThan(at('00:00', '2026-10-29').getTime());
  });

  it('«… gacha» — boshi kun boshi, oxiri aytilgan soat', () => {
    const w = normalizeTimeWindow({ end: at('14:00'), kind: 'until' });
    expect(w).toEqual({ at: at('00:00'), end: at('14:00'), kind: 'until' });
  });

  it('oraliq teskari yoki boshqa kunga o‘tsa rad etiladi', () => {
    expect(() =>
      normalizeTimeWindow({ at: at('17:00'), end: at('14:00'), kind: 'range' }),
    ).toThrow(BadRequestException);
    expect(() =>
      normalizeTimeWindow({
        at: at('20:00'),
        end: at('05:00', '2026-10-29'),
        kind: 'range',
      }),
    ).toThrow(BadRequestException);
    expect(() => normalizeTimeWindow({ at: at('10:00'), kind: 'soon' })).toThrow(
      BadRequestException,
    );
  });

  it('bo‘sh qiymat — vaqt kelishilmagan', () => {
    expect(normalizeTimeWindow({ at: null, kind: 'range' })).toEqual({
      at: null,
      end: null,
      kind: null,
    });
  });

  it('kechikish FAQAT oraliq oxiridan (aniq vaqtda — muhlat bilan)', () => {
    expect(
      windowDeadline({ at: at('14:00'), end: at('17:00'), kind: 'range' }),
    ).toEqual(at('17:00'));
    expect(windowDeadline({ at: at('14:00'), end: null, kind: 'exact' })).toEqual(
      new Date(at('14:00').getTime() + EXACT_TIME_GRACE_MINUTES * 60_000),
    );
    const day = normalizeTimeWindow({ at: at('10:00'), kind: 'day' });
    expect(windowDeadline(day)).toEqual(day.end);
    expect(windowDeadline({ at: null, end: null, kind: null })).toBeNull();
  });

  it('SQL aksi o‘sha muhlatni ishlatadi', () => {
    expect(windowDeadlineSql('o.a', 'o.e')).toBe(
      `COALESCE(o.e, o.a + interval '${EXACT_TIME_GRACE_MINUTES} minutes')`,
    );
  });

  it('eslatma: «kun davomida» da yo‘q, «… gacha» da — oxiriga', () => {
    expect(
      reminderAnchor(normalizeTimeWindow({ at: at('10:00'), kind: 'day' })),
    ).toBeNull();
    expect(
      reminderAnchor(normalizeTimeWindow({ end: at('14:00'), kind: 'until' })),
    ).toEqual(at('14:00'));
    expect(
      reminderAnchor({ at: at('14:00'), end: at('17:00'), kind: 'range' }),
    ).toEqual(at('14:00'));
  });

  it('matn mijoz aytganidek', () => {
    const range = { at: at('14:00'), end: at('17:00'), kind: 'range' as const };
    expect(timeWindowLabel(range, 'uz', NOW)).toBe('Bugun, 14:00–17:00');
    expect(
      timeWindowLabel(
        normalizeTimeWindow({ at: at('10:00', '2026-10-29'), kind: 'day' }),
        'uz',
        NOW,
      ),
    ).toBe('Ertaga, kun davomida');
    expect(
      timeWindowLabel(
        normalizeTimeWindow({ end: at('14:00', '2026-11-02'), kind: 'until' }),
        'uz',
        NOW,
      ),
    ).toBe('2-noyabr, 14:00 gacha');
    expect(
      timeWindowLabel({ at: at('14:00'), end: null, kind: 'exact' }, 'ru', NOW),
    ).toBe('Сегодня 14:00');
    // Tarix uchun — doim sana bilan.
    expect(timeWindowLabel(range, 'uz', null)).toBe('28-oktabr, 14:00–17:00');
  });

  it('turi yo‘q eski yozuv aniq vaqt deb o‘qiladi', () => {
    expect(orderWindow({ deliveryScheduledAt: at('14:00') }, 'delivery')).toEqual({
      at: at('14:00'),
      end: null,
      kind: 'exact',
    });
  });
});

describe('routeDayOf — reys qaysi kunga tegishli', () => {
  const now = new Date('2026-10-28T23:40:00+05:00');
  const w = (iso: string | null, kind: 'exact' | 'day' = 'exact') =>
    normalizeTimeWindow({ at: iso ?? undefined, kind: iso ? kind : null });

  it('bugun va o‘tgan kunlar — bugungi reys (kechikkan ham)', () => {
    expect(routeDayOf(w('2026-10-28T14:00:00+05:00'), now)).toBe('today');
    expect(routeDayOf(w('2026-10-25T10:00:00+05:00'), now)).toBe('today');
  });
  it('ertaga (kun davomida ham) — reysga kirmaydi', () => {
    // «Kun davomida» boshi yarim tun — UTC da hali bugun, Toshkentda ertaga.
    expect(routeDayOf(w('2026-10-29T12:00:00+05:00', 'day'), now)).toBe('tomorrow');
    expect(routeDayOf(w('2026-10-29T09:00:00+05:00'), now)).toBe('tomorrow');
    // Yarim tundan keyingi aniq vaqt — shu kechaning ishi (reys kuni 04:00 da).
    expect(routeDayOf(w('2026-10-29T00:05:00+05:00'), now)).toBe('today');
  });
  it('keyinroq va vaqtsiz', () => {
    expect(routeDayOf(w('2026-11-02T10:00:00+05:00'), now)).toBe('later');
    expect(routeDayOf(w(null), now)).toBe('unscheduled');
  });
});

describe('leavesTodayRoute — haydovchi yangi vaqtida bugungi reysdan chiqishi', () => {
  const now = new Date('2026-10-28T23:40:00+05:00');
  const w = (iso: string | null) =>
    normalizeTimeWindow({ at: iso ?? undefined, kind: iso ? 'exact' : null });

  it('bugun / kechikkan — reysda qoladi', () => {
    expect(leavesTodayRoute(w('2026-10-28T14:00:00+05:00'), now)).toBe(false);
    expect(leavesTodayRoute(w('2026-10-25T10:00:00+05:00'), now)).toBe(false);
  });
  it('ertaga / keyinroq — bugungi ro‘yxatdan chiqadi', () => {
    expect(leavesTodayRoute(w('2026-10-29T12:00:00+05:00'), now)).toBe(true);
    expect(leavesTodayRoute(w('2026-11-02T10:00:00+05:00'), now)).toBe(true);
  });
  it('vaqtsiz — chiqmaydi (reysga umuman kirmagan)', () => {
    expect(leavesTodayRoute(w(null), now)).toBe(false);
  });
});

describe('assertWindowNotPast — o\'tgan vaqt yangi kelishuv emas', () => {
  const now = new Date('2026-10-28T14:07:00+05:00');
  const t = (hhmm: string) => new Date(`2026-10-28T${hhmm}:00+05:00`);

  it('oxiri o\'tgan oraliq rad', () => {
    expect(() =>
      assertWindowNotPast({ at: t('09:00'), end: t('13:00'), kind: 'range' }, null, now),
    ).toThrow(BadRequestException);
  });
  it('davom etayotgan oraliq va hozirgi qadam — o\'tadi', () => {
    expect(() =>
      assertWindowNotPast({ at: t('14:00'), end: t('17:00'), kind: 'range' }, null, now),
    ).not.toThrow();
    expect(() =>
      assertWindowNotPast({ at: t('14:00'), end: null, kind: 'exact' }, null, now),
    ).not.toThrow();
  });
  it('o\'zgarmagan eski vaqt — jim', () => {
    const w = { at: t('09:00'), end: t('13:00'), kind: 'range' as const };
    expect(() => assertWindowNotPast(w, { ...w }, now)).not.toThrow();
  });
});
