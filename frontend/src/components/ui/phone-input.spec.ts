import { describe, expect, it } from 'vitest';
import { formatPhoneDisplay } from '@/lib/phone';
import { caretAfterDigits } from './phone-input';

/**
 * Telefon maydonida o'rtadagi raqam o'chirilganda kursor OXIRIGA sakramasin
 * (foydalanuvchi: «o'rtasidan o'chiraman desam oxiridan o'chiryapti»).
 */
describe('telefon maydoni — kursor joyi', () => {
  it('o‘chirilgan raqam o‘rnida qoladi, oxiriga sakramaydi', () => {
    // «+998 90 123 45 67» — «3» dan keyin Backspace → «2» o'chadi.
    const after = formatPhoneDisplay('+99890134567');
    expect(after).toBe('+998 90 134 56 7');
    // Kursordan oldin «+998 90 1» = 6 raqam: kursor «1» dan keyin.
    expect(after.slice(0, caretAfterDigits(after, 6))).toBe('+998 90 1');
  });

  it('bo‘shliqlardan sakrab o‘tadi va chegaradan chiqmaydi', () => {
    const f = '+998 90 123 45 67';
    expect(f.slice(0, caretAfterDigits(f, 5))).toBe('+998 90');
    expect(caretAfterDigits(f, 0)).toBe(0);
    expect(caretAfterDigits(f, 99)).toBe(f.length);
  });
});
