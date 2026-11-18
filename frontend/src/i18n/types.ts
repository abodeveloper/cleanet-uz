/**
 * `uz-New` — yangi o'zbek lotin alifbosi (ö, ğ, ş, ç), `uz-latn` dan avtomatik
 * hosil qilinadi (`new-alphabet.ts`). Kod qisqa: `users.preferred_locale`
 * ustuni 10 belgi.
 */
export type Locale = 'uz-Latn' | 'uz-New' | 'uz-Cyrl' | 'ru' | 'en';

export type TranslationParams = Record<string, string | number>;

export interface LocaleOption {
  value: Locale;
  label: string;
  short: string;
}
