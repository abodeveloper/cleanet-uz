import { describe, expect, it } from 'vitest';
import { toNewAlphabet, toNewAlphabetText } from './new-alphabet';
import { resources } from './resources';
import { uzLatn } from './locales/uz-latn';
import { getNestedValue } from './utils';

/**
 * Guard: yangi alifbo (`uz-New`) `uz-latn` dan avtomatik hosil qilinadi.
 * O'giruvchi faqat to'rt harfni almashtiradi va parametr, chet so'z, texnik
 * yozuv hamda til nomlariga tegmaydi.
 */
describe('yangi alifbo o‘giruvchisi', () => {
  it('to‘rt harf: o‘ → ö, g‘ → ğ, sh → ş, ch → ç', () => {
    expect(toNewAlphabetText('O‘zbek tili')).toBe('Özbek tili');
    expect(toNewAlphabetText("Ko'rpa yo'q")).toBe('Körpa yöq');
    expect(toNewAlphabetText('G‘alaba, tog‘')).toBe('Ğalaba, toğ');
    expect(toNewAlphabetText('Shoshilinch buyurtma')).toBe('Şoşilinç buyurtma');
    expect(toNewAlphabetText('Chiqim, ishchi')).toBe('Çiqim, işçi');
    expect(toNewAlphabetText('O‘CHIRILMAYDI')).toBe('ÖÇIRILMAYDI');
  });

  it('hozirgi yozuvdagi hamma tutuq shakli taniladi', () => {
    for (const mark of ['‘', 'ʻ', "'", '’', '`']) {
      expect(toNewAlphabetText(`so${mark}m`)).toBe('söm');
    }
  });

  it('tutuq belgisi va ng o‘zgarmaydi', () => {
    expect(toNewAlphabetText("ma'lumot, san'at")).toBe("ma'lumot, san'at");
    expect(toNewAlphabetText('tong')).toBe('tong');
  });

  it('s‘h — ikki alohida tovush, ş emas', () => {
    expect(toNewAlphabetText("Is'hoq")).toBe("Is'hoq");
  });

  it('parametr, havola, chet so‘z va texnik yozuvga tegilmaydi', () => {
    expect(toNewAlphabetText('{{shortId}} ni o‘chirish')).toBe('{{shortId}} ni öçiriş');
    expect(toNewAlphabetText('https://t.me/shop_bot')).toBe('https://t.me/shop_bot');
    expect(toNewAlphabetText('Chrome va Merchant')).toBe('Chrome va Merchant');
    expect(toNewAlphabetText('Chrome’da, AI Studio’dagi')).toBe('Chrome’da, AI Studio’dagi');
    expect(toNewAlphabetText('gemini-3.6-flash')).toBe('gemini-3.6-flash');
    expect(toNewAlphabetText('deepseek-ai/DeepSeek-V4-Flash')).toBe(
      'deepseek-ai/DeepSeek-V4-Flash',
    );
  });

  it('oddiy chiziqli va sleshli so‘zlar o‘giriladi', () => {
    expect(toNewAlphabetText('3-chorak')).toBe('3-çorak');
    expect(toNewAlphabetText('kelish/yetkazish')).toBe('keliş/yetkaziş');
    expect(toNewAlphabetText('F.I.Sh')).toBe('F.I.Ş');
  });

  it('tuzilma va kalitlar saqlanadi, til nomlari o‘z yozuvida qoladi', () => {
    const converted = toNewAlphabet(uzLatn);
    expect(Object.keys(converted)).toEqual(Object.keys(uzLatn));
    expect(converted.locale).toBe(uzLatn.locale);
    expect(converted.locale.names.uzLatn).toBe('O‘zbek');
  });

  it('uz-New resurslarda bor va interpolyatsiya parametrlari buzilmagan', () => {
    const latn = resources['uz-Latn'] as Record<string, unknown>;
    const fresh = resources['uz-New'] as Record<string, unknown>;
    const params = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join();
    const walk = (node: unknown, path: string[]) => {
      if (typeof node === 'string') {
        const key = path.join('.');
        expect(params(getNestedValue(fresh, key) ?? ''), key).toBe(params(node));
        return;
      }
      if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node)) walk(v, [...path, k]);
      }
    };
    walk(latn, []);
  });
});
