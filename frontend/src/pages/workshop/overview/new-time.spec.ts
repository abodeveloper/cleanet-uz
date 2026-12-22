import { describe, expect, it } from 'vitest';
import { newTimeDraft } from './new-time';

describe('«Yangi vaqt» oynasi', () => {
  const today = '2026-12-22';

  it('eski muddatning soati, ertaga', () => {
    // 21-dekabr 18:00 (Toshkent)
    expect(newTimeDraft('2026-12-21T13:00:00.000Z', null, today)).toEqual({ day: '2026-12-23', time: '18:00' });
    expect(newTimeDraft(null, null, today)).toEqual({ day: '2026-12-23', time: '18:00' });
  });

  it('eng erta tayyor bo‘lishi keyinroq bo‘lsa — o‘sha kunga suriladi, soati o‘zgarmaydi', () => {
    // 24-dekabr 10:30: ertangi 18:00 ulgurmaydi, 24-dekabr 18:00 bo'ladi.
    expect(newTimeDraft('2026-12-21T13:00:00.000Z', '2026-12-24T05:30:00.000Z', today).day).toBe('2026-12-24');
    // Ertaga 10:30 — ertangi 18:00 yetarli.
    expect(newTimeDraft('2026-12-21T13:00:00.000Z', '2026-12-23T05:30:00.000Z', today).day).toBe('2026-12-23');
  });
});
