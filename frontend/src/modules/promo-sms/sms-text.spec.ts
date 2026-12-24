import { describe, expect, it } from 'vitest';
import { smsCostlyChar, smsParts, smsPlain } from './sms-text';

describe('SMS sanash (server `smsSegments` bilan bir xil)', () => {
  it('lotin 160/153, kirill va emoji 70/67', () => {
    expect([smsParts(''), smsParts('a'.repeat(160)), smsParts('a'.repeat(161)), smsParts('a'.repeat(307))]).toEqual([0, 1, 2, 3]);
    expect([smsParts('ж'.repeat(70)), smsParts('ж'.repeat(71)), smsParts('ж'.repeat(135))]).toEqual([1, 2, 3]);
    expect(smsParts('a'.repeat(69) + '🎁')).toBe(2);
    expect(smsParts('['.repeat(81))).toBe(2);
  });

  it('tutuq belgisi, qo‘shtirnoq va tire arzon tarifda qoladi', () => {
    const plain = smsPlain('«Bo‘sh»  vaqt — № 5…');
    expect(plain).toBe('"Bo\'sh" vaqt - No 5...');
    expect(smsCostlyChar(plain)).toBeNull();
    expect(smsCostlyChar('Toza гилам')).toBe('г');
  });
});
