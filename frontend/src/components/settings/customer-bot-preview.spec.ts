import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOT_PREVIEW, previewAbout } from './customer-bot-preview';

const server = (file: string) =>
  readFileSync(join(__dirname, '../../../../backend/src/modules/telegram-bot', file), 'utf8');
const copy = server('telegram-customer-copy.ts');
const links = server('kabinet-links.ts');

/** Namuna botning HAQIQIY matnini ko'rsatsin — u jimgina eskirib qolgan edi. */
describe('salomlashuv namunasi — bot matni bilan bir xil', () => {
  it.each(['uz', 'ru'] as const)('%s', (locale) => {
    const { buttons, about, ...lines } = BOT_PREVIEW[locale];
    for (const text of [...Object.values(lines).flat(), ...about.filter(Boolean)])
      expect(copy).toContain(text);
    for (const button of Object.values(buttons)) expect(links).toContain(`'${button}'`);
  });

  it('buyumlar: to‘rttagacha, ko‘p bo‘lsa «va boshqa»', () => {
    expect(previewAbout('uz', 'Chisto', ['Gilam', 'Ko‘rpa', 'Parda', 'Divan', 'Yostiq'])).toBe(
      'Chisto gilam, ko‘rpa, parda, divan va boshqa buyumlarni yuvadi.',
    );
    expect(previewAbout('uz', 'Chisto', ['Gilam'])).toBe('Chisto gilamni yuvadi.');
    expect(previewAbout('ru', 'Chisto', ['Ковёр'])).toBe('Chisto принимает в чистку: ковёр.');
    expect(previewAbout('uz', 'Chisto', [])).toBe('Chisto — mijozlar uchun bot.');
  });
});
