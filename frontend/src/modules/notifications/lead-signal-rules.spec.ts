import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leadRequestId, leadSignalOf, tabTitle } from './lead-signal-rules';

describe('murojaat signali', () => {
  it('mijoz yozsa — ovoz va «Javob yozish»; kuzatuvchiga ovozsiz', () => {
    expect(leadSignalOf('telegram_message', false)).toEqual({ action: 'write', ring: true });
    expect(leadSignalOf('missed_call_request', false)).toEqual({ action: 'open', ring: true });
    expect(leadSignalOf('instagram_request', true)).toEqual({ action: 'write', ring: false });
    expect(leadSignalOf('order_request_slow', true)).toMatchObject({ ring: false });
  });

  it('boshqa ish xabarlari jiringlamaydi', () => {
    for (const type of ['order_created', 'item_washed', 'customer_rating_low', 'assistant_reminder']) {
      expect(leadSignalOf(type, false)).toBeNull();
    }
  });

  it('serverdagi har murojaat xabari qamralgan', () => {
    const topics = readFileSync(
      resolve(__dirname, '../../../../backend/src/modules/notifications/notification-topics.ts'),
      'utf8',
    );
    const types = [...topics.matchAll(/^ {2}(\w+): 'followup',$/gm)].map((m) => m[1]!);
    // Shaxsiy qayta aloqa eslatmasi — murojaat emas.
    const missing = types.filter((x) => x !== 'followup_reminder' && !leadSignalOf(x, false));
    expect(types.length).toBeGreaterThan(8);
    expect(missing).toEqual([]);
  });

  it('havoladagi murojaat va yorliq yozuvi', () => {
    expect(leadRequestId('/order-requests?scope=all&id=abc')).toBe('abc');
    expect(leadRequestId('/order-requests/overview')).toBeNull();
    expect(leadRequestId('/orders/1')).toBeNull();
    expect(leadRequestId(undefined)).toBeNull();
    expect([0, 5, 120].map(tabTitle)).toEqual(['Cleanet', '(5) Cleanet', '(99+) Cleanet']);
  });
});
