import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOT_PREVIEW } from './customer-bot-preview';

const copy = readFileSync(
  join(__dirname, '../../../../backend/src/modules/telegram-bot/telegram-customer-copy.ts'),
  'utf8',
);

/** Namuna botning HAQIQIY matnini ko'rsatsin — u jimgina eskirib qolgan edi. */
describe('salomlashuv namunasi — bot matni bilan bir xil', () => {
  it.each(['uz', 'ru'] as const)('%s', (locale) => {
    const { buttons, order, ...lines } = BOT_PREVIEW[locale];
    for (const text of [...Object.values(lines), ...order]) expect(copy).toContain(text);
    for (const button of Object.values(buttons)) {
      const [emoji, ...label] = button.split(' ');
      expect(copy).toContain(`emoji: '${emoji}'`);
      expect(copy).toContain(`${locale}: '${label.join(' ')}'`);
    }
  });
});
