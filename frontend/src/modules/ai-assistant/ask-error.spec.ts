import { describe, expect, it } from 'vitest';
import { classifyAskError } from './ask-error';

describe('AI xatosi turi', () => {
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
