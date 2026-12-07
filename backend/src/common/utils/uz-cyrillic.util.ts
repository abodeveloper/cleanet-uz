/**
 * O'zbek lotin yozuvi → kirill. Kabinetda «Ўзбекча» tanlagan mijozga server
 * matni shu bilan o'giriladi (alohida tarjima fayli YO'Q — matn faqat
 * lotinda yoziladi). Chet so'zlar, havolalar, @nomlar, raqamlar tegilmaydi.
 */
const FOREIGN = new Set(
  [
    'click',
    'payme',
    'uzum',
    'telegram',
    'instagram',
    'whatsapp',
    'facebook',
    'youtube',
    'tiktok',
    'google',
    'yandex',
    'cleanet',
    'id',
    'ok',
  ].map((w) => w.toLowerCase()),
);

const APOS = "[‘’ʻʼ'`]";
const DIGRAPHS: [RegExp, string][] = [
  [new RegExp(`o${APOS}`, 'g'), 'ў'],
  [new RegExp(`O${APOS}`, 'g'), 'Ў'],
  [new RegExp(`g${APOS}`, 'g'), 'ғ'],
  [new RegExp(`G${APOS}`, 'g'), 'Ғ'],
  [/sh/g, 'ш'],
  [/S[hH]/g, 'Ш'],
  [/ch/g, 'ч'],
  [/C[hH]/g, 'Ч'],
  [/yo/g, 'ё'],
  [/Y[oO]/g, 'Ё'],
  [/yu/g, 'ю'],
  [/Y[uU]/g, 'Ю'],
  [/ya/g, 'я'],
  [/Y[aA]/g, 'Я'],
  [/ye/g, 'е'],
  [/Y[eE]/g, 'Е'],
];

const SINGLE: Record<string, string> = {
  a: 'а',
  b: 'б',
  c: 'с',
  d: 'д',
  e: 'е',
  f: 'ф',
  g: 'г',
  h: 'ҳ',
  i: 'и',
  j: 'ж',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  o: 'о',
  p: 'п',
  q: 'қ',
  r: 'р',
  s: 'с',
  t: 'т',
  u: 'у',
  v: 'в',
  w: 'в',
  x: 'х',
  y: 'й',
  z: 'з',
};

function word(w: string): string {
  if (FOREIGN.has(w.toLowerCase().replace(new RegExp(APOS, 'g'), ''))) return w;
  const upper = w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w);
  let s = w;
  // Boshdagi «e» — «э» (eshik → эшик), ichidagisi «е».
  s = s.replace(/^e/, 'э').replace(/^E/, 'Э');
  for (const [re, to] of DIGRAPHS) s = s.replace(re, to);
  // Tutuq belgisi (ma'lumot → маълумот).
  s = s.replace(new RegExp(APOS, 'g'), 'ъ');
  s = s.replace(/[A-Za-z]/g, (ch) => {
    const low = SINGLE[ch.toLowerCase()];
    if (!low) return ch;
    return ch === ch.toLowerCase() ? low : low.toUpperCase();
  });
  return upper ? s.toUpperCase() : s;
}

/** Matnni kirillga o'giradi (havola, @nom, e-pochta va raqamli kodlar tegilmaydi). */
export function toCyrillic(text: string): string {
  if (!text || !/[A-Za-z]/.test(text)) return text;
  return text.replace(
    /(https?:\/\/\S+|\S+@\S+|@[\w.]+)|([A-Za-z‘’ʻʼ'`]+)/g,
    (m, skip: string | undefined, w: string | undefined) => {
      if (skip) return m;
      if (!w) return m;
      // So'z boshidagi/oxiridagi tutuq — tirnoq (bezak), harf emas.
      const lead = w.match(new RegExp(`^${APOS}+`))?.[0] ?? '';
      const tail = w.match(new RegExp(`(?<![oOgG])${APOS}+$`))?.[0] ?? '';
      const core = w.slice(lead.length, w.length - tail.length);
      return lead + (core ? word(core) : '') + tail;
    },
  );
}

/** ISO sana yoki texnik qiymatmi — o'girilmaydi. */
function isTechnical(s: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}T/.test(s) ||
    /^#?[0-9a-f]{6}$/i.test(s) ||
    /^[a-z_]+$/.test(s)
  );
}

/**
 * Javobni kirillga o'giradi: faqat odam o'qiydigan matn. Bazadagi nomlar
 * (korxona, mijoz, xizmat nomi, manzil), havolalar va kodlar — tegilmaydi.
 */
export const CYRILLIC_SKIP_KEYS = new Set([
  'id',
  'key',
  'kind',
  'status',
  'state',
  'mode',
  'fulfillmentMode',
  'itemKind',
  'groupKey',
  'unit',
  'color',
  'logo',
  'locale',
  'token',
  'url',
  'botLink',
  'logoUrl',
  'before',
  'after',
  'phone',
  'phones',
  'display',
  'name',
  'fullName',
  'address',
  'services',
  'serviceIds',
  'companyName',
  'at',
  'createdAt',
  'since',
  // E'lonlar: rasm manzili va tugma kodi.
  'photo',
  'button',
]);

/** Butunlay o'girilmaydigan qism — tahrir qoralamasi (saqlanganda lotin matn qolsin). */
export const CYRILLIC_SKIP_TREES = new Set(['draft']);

/** Javobdagi odam o'qiydigan matnni `convert` bilan o'giradi (nomlar, kodlar, qoralama — tegilmaydi). */
export function convertDeep<T>(
  value: T,
  convert: (s: string) => string,
  key?: string,
): T {
  if (typeof value === 'string') {
    if (key && CYRILLIC_SKIP_KEYS.has(key)) return value;
    return (isTechnical(value) ? value : convert(value)) as T;
  }
  if (Array.isArray(value))
    return (value as unknown[]).map((v): unknown =>
      convertDeep(v, convert, key),
    ) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] =
        CYRILLIC_SKIP_TREES.has(k) ||
        (CYRILLIC_SKIP_KEYS.has(k) && typeof v !== 'object')
          ? v
          : convertDeep(v, convert, k);
    }
    return out as T;
  }
  return value;
}

export function cyrillicDeep<T>(value: T, key?: string): T {
  return convertDeep(value, toCyrillic, key);
}

/**
 * Yangi o'zbek lotin alifbosi (O'RQ–1184): o‘ → ö, g‘ → ğ, sh → ş, ch → ç.
 * Web interfeysidagi `i18n/new-alphabet.ts` bilan bir qoida (chet so'zlar,
 * havola, @nom, `s'h` tegilmaydi).
 */
const NEW_FOREIGN = new Set([
  'chrome',
  'english',
  'merchant',
  'flash',
  'shop',
  'cache',
  'push',
  'whatsapp',
  'cash',
  'search',
  'click',
  'cleanet',
  'telegram',
  'instagram',
]);

export function toNewLatin(text: string): string {
  if (!text || !/[A-Za-z]/.test(text)) return text;
  return text.replace(
    /(https?:\/\/\S+|\S+@\S+|@[\w.]+)|([A-Za-z‘’ʻʼ'`]+)/g,
    (m, skip: string | undefined, w: string | undefined) => {
      if (skip || !w) return m;
      if (NEW_FOREIGN.has(w.toLowerCase())) return w;
      return w
        .replace(/o[‘’ʻʼ'`]/g, 'ö')
        .replace(/O[‘’ʻʼ'`]/g, 'Ö')
        .replace(/g[‘’ʻʼ'`]/g, 'ğ')
        .replace(/G[‘’ʻʼ'`]/g, 'Ğ')
        .replace(/SH/g, 'Ş')
        .replace(/Sh/g, 'Ş')
        .replace(/sh/g, 'ş')
        .replace(/CH/g, 'Ç')
        .replace(/Ch/g, 'Ç')
        .replace(/ch/g, 'ç');
    },
  );
}

export function newLatinDeep<T>(value: T): T {
  return convertDeep(value, toNewLatin);
}
