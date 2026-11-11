import { isDutyActive } from './duty';
import { describe, expect, it } from 'vitest';
import type { DriverSuggestion } from '../types';
import {
  assignSourceKey,
  dispatchBlockKey,
  pinAtLimitKeys,
  suggestionLine,
  transferMinutesLeft,
} from './dispatch-text';

const t = (key: string, p?: Record<string, string | number>) =>
  p ? `${key}(${Object.values(p).join(',')})` : key;

const s = (o: Partial<DriverSuggestion>): DriverSuggestion => ({
  driverId: 'd',
  name: 'Sardor',
  avatarUrl: null,
  presence: 'working',
  skip: null,
  open: 0,
  extraMinutes: 10,
  extraKm: 3.4,
  newLate: 0,
  newLateMinutes: 0,
  current: false,
  best: false,
  onRoute: false,
  atLimit: false,
  ...o,
});

describe('tavsiya qatori', () => {
  it('nomzod emas — faqat sababi', () => {
    expect(suggestionLine(t, s({ skip: 'off' }), true)).toBe('dispatch.skip.off');
  });

  it('yo‘l, kechikish va ish yuki', () => {
    expect(suggestionLine(t, s({ open: 2 }), true)).toBe(
      'dispatch.suggest.extraKm(3,4) · dispatch.suggest.onTime · dispatch.suggest.open(2)',
    );
    expect(suggestionLine(t, s({ extraKm: 0.2, newLate: 1 }), true)).toContain(
      'dispatch.suggest.onTheWay · dispatch.suggest.late(1)',
    );
  });

  it('boshqalarning qo‘shimcha kechikishi soat-daqiqada', () => {
    expect(suggestionLine(t, s({ newLateMinutes: 90 }), true)).toContain('dispatch.suggest.moreLate(');
  });

  it('muddati o‘tgan buyurtmada «kechikmaydi» deyilmaydi', () => {
    expect(suggestionLine(t, s({}), true, true)).toContain('dispatch.suggest.othersOnTime');
  });

  it('yo‘l hisoblanmagan (xaritasiz / ertangi) — faqat ish yuki', () => {
    expect(suggestionLine(t, s({}), false)).toBe('dispatch.suggest.free');
  });
});

describe('belgilar', () => {
  it('kim bergan: o‘zi olgani belgisiz', () => {
    expect(assignSourceKey('auto')).toBe('dispatch.source.auto');
    expect(assignSourceKey('manual')).toBe('dispatch.source.manual');
    expect(assignSourceKey('claim')).toBeNull();
    expect(dispatchBlockKey(null)).toBeNull();
    expect(dispatchBlockKey('late')).toBe('dispatch.block.late');
  });

  it('soft limmit matni olib kelish va yetkazishni aralashtirmaydi', () => {
    expect(pinAtLimitKeys('pickup').title).toContain('pickupTitle');
    expect(pinAtLimitKeys('delivery').title).toContain('deliveryTitle');
    expect(pinAtLimitKeys('pickup').title).not.toBe(pinAtLimitKeys('delivery').title);
  });

  it('taklif muddati — manfiy emas', () => {
    const now = Date.parse('2026-10-29T10:00:00Z');
    expect(transferMinutesLeft('2026-10-29T10:14:10Z', now)).toBe(15);
    expect(transferMinutesLeft('2026-10-29T09:00:00Z', now)).toBe(0);
  });
});

describe('vaqtdan tashqari ish tugmalarni yashirmaydi', () => {
  it('ish kuni yopiq bo‘lsa ham ochiq', () => {
    const off = { startedAt: null, endedAt: null };
    expect(isDutyActive(off)).toBe(false);
    expect(isDutyActive({ ...off, offHoursWork: { orderNumber: 7, when: null } })).toBe(true);
  });
});
