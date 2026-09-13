import { isUserOnline, USER_ONLINE_WINDOW_MS } from './user-presence.util';

describe('isUserOnline', () => {
  const now = Date.parse('2026-09-12T10:00:00.000Z');

  it('null — oflayn', () => {
    expect(isUserOnline(null, now)).toBe(false);
  });

  it('oyna ichida — onlayn', () => {
    const at = new Date(now - USER_ONLINE_WINDOW_MS + 1000);
    expect(isUserOnline(at, now)).toBe(true);
  });

  it('oyna tashqarida — oflayn', () => {
    const at = new Date(now - USER_ONLINE_WINDOW_MS - 1000);
    expect(isUserOnline(at, now)).toBe(false);
  });
});
