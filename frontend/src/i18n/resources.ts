import type { Locale } from './types';
import type { TranslationSchema } from './locales/uz-latn';
import { uzLatn } from './locales/uz-latn';
import { uzCyrl } from './locales/uz-cyrl';
import { ru } from './locales/ru';
import { en } from './locales/en';
import { toNewAlphabet } from './new-alphabet';

export const resources: Record<Locale, TranslationSchema> = {
  'uz-Latn': uzLatn,
  'uz-New': toNewAlphabet(uzLatn),
  'uz-Cyrl': uzCyrl,
  ru,
  en,
};
