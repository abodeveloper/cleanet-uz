import { afterEach, describe, expect, it, vi } from 'vitest';
import { savePendingConsent, takePendingConsent } from './consent-store';

// Test muhiti `node` — brauzer xotirasi o'rniga oddiy Map.
const mem = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});

describe('kirish paytidagi rozilik tanlovi', () => {
  afterEach(() => vi.useRealTimers());

  it('bir marta olinadi, korxonaga bog‘langan', () => {
    savePendingConsent('co1', true);
    expect(takePendingConsent('co2')).toBeNull();
    expect(takePendingConsent('co1')).toEqual({ promoSms: true });
    expect(takePendingConsent('co1')).toBeNull();
  });

  it('yarim soatdan eski tanlov ishlatilmaydi (boshqa odam kirgan bo‘lishi mumkin)', () => {
    vi.useFakeTimers();
    savePendingConsent('co1', false);
    vi.advanceTimersByTime(31 * 60_000);
    expect(takePendingConsent('co1')).toBeNull();
  });
});
