import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { ru } from '@/i18n/locales/ru';
import { en } from '@/i18n/locales/en';

/**
 * Drift-guard: OMBORNI BOSHQARADIGAN ODAM OMBORNI KO'RSIN.
 *
 * Ombor sahifasida ikki bo'lim bor: «Omborga qo'yish» (bajariladigan
 * navbat) va «Omborda» (javondagi zaxira). Ikkalasi ham sahifani ocha
 * oladigan har kimga ko'rinadi — javonga qo'ygan odam o'sha javondan
 * buyumni topishi ham kerak.
 *
 * Ilgari bo'lim ROL bo'yicha qamalgan edi (`role === 'packager'`),
 * holbuki omborga qo'yish huquqi SOZLAMADAN keladi: bir xil huquqli
 * yuvuvchi ikkala bo'limni ko'rar, sozlamada belgilangan qadoqlovchi esa
 * bo'sh sahifaga tushib qolardi.
 */
describe('ombor — bo‘limlar roldan qamalmaydi', () => {
  /** Izohlar tashlanadi — ular qoidani TUSHUNTIRADI, buzmaydi. */
  const codeOf = (path: string) =>
    readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

  const web = codeOf(join(__dirname, 'WarehousePage.tsx'));
  const mobile = codeOf(join(__dirname, '../../../mobile/app/warehouse.tsx'));

  for (const [name, src] of [
    ['web', web],
    ['mobil', mobile],
  ] as const) {
    it(`${name}: rolga qarab bo‘lim yashirilmaydi`, () => {
      expect(src).not.toMatch(/isPackager/);
      expect(src).not.toMatch(/showPendingOnly/);
      expect(src).not.toMatch(/role === ['"]packager['"]/);
    });

    it(`${name}: ikkala bo‘lim ham chiziladi`, () => {
      expect(src).toContain('pending_storage');
      expect(src).toContain('in_storage');
      expect(src).toMatch(/tasks\.warehouse\.stage\.pending/);
      expect(src).toMatch(/tasks\.warehouse\.stage\.stored/);
    });
  }

  it('odatiy bo‘lim — qo‘yish navbati', () => {
    // Sahifaga sidebar badge'i olib keladi va u aynan shu navbatni sanaydi.
    for (const src of [web, mobile]) {
      expect(src).toMatch(
        /const stage = filters\.filters\.status \|\| ['"]pending_storage['"]/,
      );
    }
  });
});

/**
 * Drift-guard: OMBORGA JOYLASHTIRISH MATNIDA ROL NOMI BO'LMASIN.
 *
 * Kim joylashtirishi `WAREHOUSE_DISPATCH` sozlamasidan keladi va u
 * korxonada yuvuvchi ham, rahbar ham bo'lishi mumkin. Shu sababli
 * «qadoqlovchi omborga joylashtiradi» degan matn korxonaning yarmida
 * YOLG'ON bo'ladi: xodim o'ziga tegishli ishni «meniki emas» deb
 * o'ylab tashlab qo'yadi.
 *
 * Matn kutilayotgan ISH haqida yozilsin: «buyurtma omborga
 * joylashtirilishi kutiladi».
 */
describe('omborga joylashtirish matni — ROLSIZ', () => {
  /** Sozlanadigan amalning bajaruvchisi bo'la oladigan rol nomlari. */
  const locales = [
    { name: 'uz-latn', dict: uzLatn, roles: /qadoqlovchi|yuvuvchi/i },
    { name: 'uz-cyrl', dict: uzCyrl, roles: /қадоқловчи|ювувчи/i },
    { name: 'ru', dict: ru, roles: /упаковщик|мойщик/i },
    { name: 'en', dict: en, roles: /packager|washer/i },
  ];

  /**
   * Aynan joylashtirish KUTILAYOTGANINI aytadigan matnlar. Ombor
   * bo'limining boshqa matnlarida rol nomi qonuniy bo'lishi mumkin
   * (masalan yetkazishga haydovchi tanlash), shuning uchun ro'yxat
   * ataylab aniq.
   */
  const keys = [
    'stage.pending',
    'storeHint',
    'storeTitle',
    'returnHint',
    'returnTitle',
    'awaitingStorage',
    'awaitingDispatch',
    'confirmHint',
    'confirmTitle',
    'confirmAction',
  ];

  const read = (dict: unknown, path: string) => {
    let node: unknown = dict;
    for (const part of ['tasks', 'warehouse', ...path.split('.')]) {
      node = (node as Record<string, unknown>)?.[part];
    }
    return node;
  };

  for (const { name, dict, roles } of locales) {
    for (const key of keys) {
      it(`${name}: ${key} rol nomini aytmaydi`, () => {
        const text = read(dict, key);
        expect(typeof text, `${key} matni topilmadi`).toBe('string');
        expect(String(text)).not.toMatch(roles);
      });
    }
  }
});
