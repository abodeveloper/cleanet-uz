import { describe, expect, it } from 'vitest';
import { holdWorkNudge, releaseWorkNudge, whenWorkNudgeIdle } from '../../attendance/work-start-nudge';
import { needsRequest, orderPickOptions, pickKind } from './vehicle-handover';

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
