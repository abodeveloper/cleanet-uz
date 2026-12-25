import { describe, expect, it } from 'vitest';
import { classifyAskError } from './ask-error';

describe('AI xatosi turi', () => {
  it('Cleanet hisobida pul tugadi yoki kalit rad etildi — to‘xtagan, qayta urinish yo‘q', () => {
    for (const code of ['balance', 'auth', 'model']) {
      expect(classifyAskError({ status: 503, code, message: 'x' })).toEqual({
        kind: 'paused',
        retryable: false,
      });
    }
    expect(classifyAskError({ status: 503, code: 'quota' })).toMatchObject({ kind: 'busy' });
  });

  it('server kodlari', () => {
    expect(classifyAskError({ status: 429, code: 'AI_LIMIT', message: 'Bugungi savollar tugadi' })).toEqual({
      kind: 'limit',
      retryable: false,
      detail: 'Bugungi savollar tugadi',
    });
    expect(classifyAskError({ status: 403, code: 'AI_DISABLED' })).toMatchObject({ kind: 'disabled', retryable: false });
    expect(classifyAskError({ status: 400, code: 'AI_OWN_KEY_FAILED', message: 'Kalit eskirgan' })).toMatchObject({
      kind: 'ownKey',
      retryable: false,
    });
  });

  it('mijoz tomoni: to‘xtatildi, vaqt tugadi, aloqa', () => {
    expect(classifyAskError({ code: 'CLIENT_STOPPED' })).toBe('stopped');
    expect(classifyAskError({ code: 'CLIENT_TIMEOUT' })).toMatchObject({ kind: 'timeout', retryable: true });
    expect(classifyAskError({ code: 'CLIENT_NETWORK' })).toMatchObject({ kind: 'network', retryable: true });
  });

  it('holat kodi bo‘yicha', () => {
    expect(classifyAskError({ status: 429 })).toMatchObject({ kind: 'busy', retryable: true });
    expect(classifyAskError({ status: 502 })).toMatchObject({ kind: 'server', retryable: true });
    expect(classifyAskError({ status: 400, message: 'Savol bo‘sh' })).toEqual({
      kind: 'generic',
      retryable: true,
      detail: 'Savol bo‘sh',
    });
  });
});

describe('AI chegarasi tafsiloti', () => {
  it('server yuborgan sabab, son va kim qo‘ygani o‘qiladi', () => {
    expect(
      classifyAskError({
        status: 429,
        code: 'AI_LIMIT',
        message: 'x',
        details: { reason: 'user_daily', limit: 15, used: 15, scope: 'role', isOwner: false },
      }),
    ).toMatchObject({
      kind: 'limit',
      retryable: false,
      limitInfo: { reason: 'user_daily', limit: 15, used: 15, scope: 'role', isOwner: false },
    });
  });
  it('eski server (tafsilotsiz) — umumiy chegara xabari', () => {
    const v = classifyAskError({ status: 429, code: 'AI_LIMIT', message: 'Tugadi' });
    expect(v).toMatchObject({ kind: 'limit', detail: 'Tugadi' });
    expect(v !== 'stopped' && v.limitInfo).toBeUndefined();
  });
});

describe('chegara xabari va «qoldi» yozuvi', () => {
  it('kim qo‘yganiga qarab xabar', async () => {
    const { limitMessageKey } = await import('./ask-error');
    const base = { limit: 15, used: 15, isOwner: false } as const;
    expect(limitMessageKey({ ...base, reason: 'user_daily', scope: 'role' })).toBe('dailyRole');
    expect(limitMessageKey({ ...base, reason: 'user_daily', scope: 'platform' })).toBe('dailyPlatform');
    expect(limitMessageKey({ ...base, reason: 'user_daily', scope: 'platform', isOwner: true })).toBe('dailyOwner');
    expect(limitMessageKey({ ...base, reason: 'role_off', scope: 'role' })).toBe('roleOff');
    expect(limitMessageKey({ ...base, reason: 'company_monthly', scope: null })).toBe('monthly');
  });
  it('«qoldi» faqat oxiriga yaqinlashganda; cheklanmaganda — yo‘q', async () => {
    const { quotaHint } = await import('./ask-error');
    expect(quotaHint({ usedToday: 3, dailyLimit: 30 })).toBeNull();
    expect(quotaHint({ usedToday: 25, dailyLimit: 30 })).toEqual({ left: 5, low: false });
    expect(quotaHint({ usedToday: 4, dailyLimit: 5 })).toEqual({ left: 1, low: true });
    expect(quotaHint({ usedToday: 9, dailyLimit: null })).toBeNull();
  });
});
