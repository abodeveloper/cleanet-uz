import { describe, expect, it } from 'vitest';
import { holdWorkNudge, releaseWorkNudge, whenWorkNudgeIdle } from '../../attendance/work-start-nudge';
import { blockAllowsRequest, needsRequest, orderPickOptions, pickKind, shiftTrace } from './vehicle-handover';

describe('orderPickOptions', () => {
  it('o‘ziniki → taklif → bo‘sh → begona → band', () => {
    const ordered = orderPickOptions({
      suggestedId: 'c',
      current: null,
      vehicles: [
        { id: 'a', name: 'Labo', plateNumber: null, takenBy: 'Jasur', holder: { id: 'j', name: 'Jasur' } },
        { id: 'b', name: 'Isuzu', plateNumber: null, takenBy: null },
        { id: 'c', name: 'Damas', plateNumber: null, takenBy: null },
        { id: 'd', name: 'Nexia', plateNumber: null, takenBy: null, defaultDriver: { id: 'x', name: 'Bekzod' } },
        { id: 'e', name: 'Matiz', plateNumber: null, takenBy: null, mine: true },
      ],
    });
    expect(ordered.map((v) => v.id)).toEqual(['e', 'c', 'b', 'd', 'a']);
  });
  it('buzilgan mashina taklif qilinmaydi, o‘ziniki bo‘lsa ham', () => {
    const ordered = orderPickOptions({
      suggestedId: 'a',
      current: null,
      vehicles: [
        { id: 'a', name: 'Labo', plateNumber: null, takenBy: null, mine: true, broken: true },
        { id: 'b', name: 'Damas', plateNumber: null, takenBy: null },
      ],
    });
    expect(ordered.map((v) => v.id)).toEqual(['b']);
  });
});

describe('pickKind', () => {
  const v = { id: 'a', name: 'Labo', plateNumber: null, takenBy: null };
  it('band va begona — so‘rov orqali; o‘ziniki va bo‘sh — oladi', () => {
    expect(pickKind({ ...v, holder: { id: 'j', name: 'Jasur' } }, null)).toBe('occupied');
    expect(pickKind({ ...v, defaultDriver: { id: 'x', name: 'B' } }, null)).toBe('foreign');
    expect(pickKind({ ...v, mine: true }, null)).toBe('mine');
    expect(pickKind(v, 'a')).toBe('current');
    expect(needsRequest('occupied') && needsRequest('foreign') && !needsRequest('free')).toBe(true);
  });
});

describe('ish boshlanishidagi oynalar navbati', () => {
  it('davomat oynasi ochiq turganda mashina savoli kutadi, yopilgach chiqadi', () => {
    const shown: string[] = [];
    holdWorkNudge();
    whenWorkNudgeIdle(() => shown.push('vehicle'));
    expect(shown).toEqual([]);
    releaseWorkNudge();
    expect(shown).toEqual(['vehicle']);
    whenWorkNudgeIdle(() => shown.push('again'));
    expect(shown).toEqual(['vehicle', 'again']);
  });
});

describe('shiftTrace — «Kim haydadi» izi', () => {
  const t = (k: string, p?: Record<string, string | number>) => (p ? `${k}|${Object.values(p).join(',')}` : k);
  const base = { driverId: 'a', driverName: 'Jasur', from: '2026-10-26T04:00:00Z', to: null, distanceKm: 12 };
  it('trackersiz mashinani o‘zi olgani — «joy tekshirilmagan» (sariq)', () => {
    expect(shiftTrace(t, { ...base, source: 'self', startCheck: 'skipped' })).toEqual([
      { text: 'vehicles.assign.source.self', tone: 'muted' },
      { text: 'vehicles.shift.trace.unchecked', tone: 'warn' },
    ]);
  });
  it('tekshiruvdan o‘tgani va bazada topshirilgani — so‘nik, shubha yo‘q', () => {
    const lines = shiftTrace(t, { ...base, source: 'self', startCheck: 'ok', endSource: 'tracker', endAwayM: 0 });
    expect(lines.every((l) => l.tone === 'muted')).toBe(true);
  });
  it('bazadan tashqarida yoki noma’lum joyda topshirish — sariq', () => {
    expect(shiftTrace(t, { ...base, endSource: 'phone', endAwayM: 2400 })[0]).toEqual({
      text: 'vehicles.shift.trace.endAway|2,4 km',
      tone: 'warn',
    });
    expect(shiftTrace(t, { ...base, endSource: 'none' })[0].tone).toBe('warn');
  });
  it('eski server (izsiz) — hech narsa qo‘shilmaydi', () => {
    expect(shiftTrace(t, base)).toEqual([]);
  });
  it('yo‘ldagi buyurtma to‘sig‘ini so‘rov yechmaydi', () => {
    expect(blockAllowsRequest('roadOrders')).toBe(false);
    expect(blockAllowsRequest('broken')).toBe(false);
    expect(blockAllowsRequest('trackerStale')).toBe(true);
  });
});
