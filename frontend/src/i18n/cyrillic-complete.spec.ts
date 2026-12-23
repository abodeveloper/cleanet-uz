import { describe, expect, it } from 'vitest';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { uzLatn } from '@/i18n/locales/uz-latn';

/**
 * Kirill tilida lotincha qolib ketgan o'zbekcha matn: 2026-12-23 da bosh sahifa
 * va kechish so'rovlarida 90 ga yaqin yozuv shunday edi. `check:i18n` kalit
 * BORLIGINI tekshiradi, matn o'girilganini emas.
 */
const UZBEK =
  /\b(uchun|bilan|kerak|buyum|buyurtma|mijoz|xodim|qayta|qarz|haqi?|yetkaz|kutil|tasdiq|kechi|soni|vazifa|bugun|ertaga|hozir|yo[‘']q|bo[‘']l|o[‘']t|ko[‘']r)/i;
/** Texnik nomlar va til nomining o'zi. */
const ALLOWED = /^(locale\.|common\.brand|companies\.overview|settings\.)/;

function flat(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => flat(v, path ? `${path}.${k}` : k));
}

describe('uz-cyrl', () => {
  it('lotincha qolib ketgan matn yo‘q', () => {
    const latin = new Map(flat(uzLatn));
    const left = flat(uzCyrl).filter(
      ([path, text]) => latin.get(path) === text && UZBEK.test(text) && !ALLOWED.test(path),
    );
    expect(left).toEqual([]);
  });
});
