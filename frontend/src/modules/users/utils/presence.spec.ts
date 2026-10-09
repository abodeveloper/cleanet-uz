import { describe, expect, it } from 'vitest';
import { formatPresenceLabel, hasNeverSignedIn } from './presence';

describe('formatPresenceLabel', () => {
  const t = (key: string, params?: Record<string, string | number>) => {
    if (key === 'users.presence.online') return 'Onlayn';
    if (key === 'users.presence.never') return 'Hech';
    if (key === 'users.presence.justNow') return 'Hozir';
    if (key === 'users.presence.minutesAgo') return `${params?.count}m`;
    if (key === 'users.presence.hoursAgo') return `${params?.count}h`;
    if (key === 'users.presence.daysAgo') return `${params?.count}d`;
    return key;
  };
  const formatDateTime = () => 'sana';

  it('onlaynni birinchi ko‘rsatadi', () => {
    expect(
      formatPresenceLabel(
        { isOnline: true, lastSeenAt: '2020-01-01T00:00:00.000Z' },
        t,
        formatDateTime,
      ),
    ).toBe('Onlayn');
  });

  it('oxirgi faollikni nisbiy yozadi', () => {
    const iso = new Date(Date.now() - 5 * 60_000).toISOString();
    expect(
      formatPresenceLabel({ isOnline: false, lastSeenAt: iso }, t, formatDateTime),
    ).toBe('5m');
  });

  it('ma’lumot yo‘q bo‘lsa never', () => {
    expect(
      formatPresenceLabel({ isOnline: false, lastSeenAt: null }, t, formatDateTime),
    ).toBe('Hech');
  });
});

describe('hasNeverSignedIn — hisob ochilgan, lekin hali kirmagan', () => {
  it('birinchi kirish yo‘q bo‘lsa — kirmagan', () => {
    expect(hasNeverSignedIn({ firstLoginAt: null, lastSeenAt: null })).toBe(true);
  });

  it('bir marta kirgan bo‘lsa — «uzoq vaqt kirmagan» bilan aralashmaydi', () => {
    expect(
      hasNeverSignedIn({ firstLoginAt: '2026-01-01T00:00:00.000Z', lastSeenAt: null }),
    ).toBe(false);
  });

  it('onlayn odam hech qachon «kirmagan» emas', () => {
    expect(hasNeverSignedIn({ isOnline: true, firstLoginAt: null })).toBe(false);
  });

  it('eski javob (maydon yo‘q) — oxirgi faollikka qaraladi', () => {
    expect(hasNeverSignedIn({ lastSeenAt: null })).toBe(true);
    expect(hasNeverSignedIn({ lastSeenAt: '2026-01-01T00:00:00.000Z' })).toBe(false);
  });
});
