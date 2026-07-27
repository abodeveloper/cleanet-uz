export type Locale = 'uz-Latn' | 'uz-Cyrl' | 'ru' | 'en';

export type TranslationParams = Record<string, string | number>;

export interface LocaleOption {
  value: Locale;
  label: string;
  short: string;
}
