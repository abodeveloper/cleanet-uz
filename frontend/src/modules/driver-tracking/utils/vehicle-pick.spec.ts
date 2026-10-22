import { describe, expect, it } from 'vitest';
import { holdWorkNudge, releaseWorkNudge, whenWorkNudgeIdle } from '../../attendance/work-start-nudge';
import { orderPickOptions } from './vehicle-pick';

describe('orderPickOptions', () => {
  it('kechagi mashina birinchi, keyin bo‘shlari, band mashina oxirida', () => {
    const ordered = orderPickOptions({
      suggestedId: 'c',
      vehicles: [
        { id: 'a', name: 'Labo', plateNumber: null, takenBy: 'Jasur' },
        { id: 'b', name: 'Isuzu', plateNumber: null, takenBy: null },
        { id: 'c', name: 'Damas', plateNumber: null, takenBy: null },
      ],
    });
    expect(ordered.map((v) => v.id)).toEqual(['c', 'b', 'a']);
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
