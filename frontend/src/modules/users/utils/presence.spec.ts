import { describe, expect, it } from 'vitest';
import { formatPresenceLabel } from './presence';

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
