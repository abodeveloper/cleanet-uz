import { toLatin } from '../../driver-tracking/geo-place-rules';
import { DIGIT_WORDS, foldText } from '../actions/action-text.util';

/** Savoldan buyurtma raqamini ajratib oladi (#452, «452-buyurtma» va h.k.). */
export function extractOrderRef(message: string): string | null {
  // Kirillcha «9-буюртма» ham — quyidagi naqshlar lotincha.
  const text = toLatin(message.trim());
  if (!text) return null;

  const uuidMatch = text.match(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
  );
  if (uuidMatch) return uuidMatch[0];

  // Kichik korxonada raqamlar 1 dan boshlanadi — «№ 7» / «#7» ham buyurtma.
  const hashMatch = text.match(/[#№]\s*(\d{1,8})\b/);
  if (hashMatch) return hashMatch[1];

  // «buyurtma 7» — lekin «buyurtma 5 ta» sanoq, raqam emas.
  const orderWordMatch = text.match(
    /(?:buyurtma|order|zakaz[a-z]*)\s*[#№]?\s*(\d{1,8})\b(?!\s*(?:ta|sht|sum|som|so.m)\b)/i,
  );
  if (orderWordMatch) return orderWordMatch[1];

  // «1 chi buyurtma», «3-chi buyurtmani», «5 raqamli buyurtma» — tartib
  // qo'shimchasi bo'lsa bir xonali raqam ham buyurtma (sanoq emas).
  const ordinalMatch = text.match(
    /\b(\d{1,8})\s*-?\s*(?:chi|inchi|nchi|raqamli)\s+buyurtma/i,
  );
  if (ordinalMatch) return ordinalMatch[1];

  // «9-buyurtma» — chiziqcha tartib raqami; «5 buyurtma» esa sanoq.
  const hyphenMatch = text.match(/(?<![\d-])(\d{1,8})-\s?buyurtma/i);
  if (hyphenMatch) return hyphenMatch[1];

  const numberedOrderMatch = text.match(
    /\b(\d{2,8})\s*[- ]?(?:raqamli|nom)?\s*buyurtma/i,
  );
  if (numberedOrderMatch) return numberedOrderMatch[1];

  return null;
}

/**
 * O‘zbekiston davlat raqami: «85 A 650 AA», «01A123BC».
 * Bo‘shliqsiz NORMALIZE qilib qaytaradi (moslash uchun).
 */
export function extractPlateSearch(message: string): string | null {
  const text = message.trim();
  if (!text) return null;
  const m = text.match(
    /\b(\d{2}\s*[A-Za-zА-Яа-яЁё]\s*\d{2,4}\s*[A-Za-zА-Яа-яЁё]{1,3})\b/u,
  );
  if (!m) return null;
  return m[1].replace(/\s+/g, '').toUpperCase().slice(0, 20);
}

/**
 * O‘zbekiston mobil raqami: +998XXXXXXXXX yoki 9XXXXXXXX.
 * Qisqa buyurtma raqamlari (2–8 raqam) telefon deb olinmaydi.
 */
export function extractPhoneQuery(message: string): string | null {
  const text = message.trim();
  if (!text) return null;

  const intl = text.match(
    /(?:\+?998[\s-]?)(\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2})/,
  );
  if (intl) {
    return `998${intl[1].replace(/\D/g, '')}`;
  }

  const local = text.match(/(?<!\d)(9\d{8})(?!\d)/);
  if (local) return local[1];

  return null;
}

/**
 * Promptga tushadigan tashqi matnni (baza yozuvi, mijoz menyusi) tozalaydi:
 * markdown/boshqaruv belgilari olib tashlanadi va bitta qatorga siqiladi —
 * aks holda u modelga «ko‘rsatma» yoki alohida bo‘lim bo‘lib ko‘rinishi mumkin.
 * Bo‘sh natija uchun '' qaytaradi.
 */
export function sanitizePromptText(value: unknown, max = 60): string {
  const raw =
    typeof value === 'string'
      ? value
      : typeof value === 'number'
        ? String(value)
        : '';
  const clean = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1f\x7f]+/g, ' ')
    .replace(/[`*_#>|\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return '…';
  // «***4567» qalin matn ichida markdown'ni buzardi (`**Kamola ***4567**`).
  return `…${digits.slice(-4)}`;
}

/** Log va AI javobida to‘liq telefonni yashirish. */
export function redactPii(text: string): string {
  if (!text) return text;
  return text
    .replace(/\+?998[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g, (m) =>
      maskPhone(m),
    )
    .replace(/(?<!\d)9\d{8}(?!\d)/g, (m) => maskPhone(m));
}

const ORDINAL: Record<string, string> = {
  birinchi: 'bir',
  ikkinchi: 'ikki',
  uchinchi: 'uch',
  tortinchi: 'tort',
  beshinchi: 'besh',
  oltinchi: 'olti',
  yettinchi: 'yetti',
  sakkizinchi: 'sakkiz',
  toqqizinchi: 'toqqiz',
  oninchi: 'on',
  ottizinchi: 'ottiz',
  qirqinchi: 'qirq',
  ellikinchi: 'ellik',
  yuzinchi: 'yuz',
};
const plainNumber = (w: string): string =>
  ORDINAL[w] ?? w.replace(/(?:nchi)$/, '');

/** Bir gapdagi son so'zlari: «yuz yigirma uch» → 123; son bo'lmasa — null. */
function wordsToNumber(words: string[]): number | null {
  let total = 0;
  let part = 0;
  for (const w of words) {
    if (w === 'yuz') part = (part || 1) * 100;
    else if (w === 'ming') {
      total += (part || 1) * 1000;
      part = 0;
    } else if (w in DIGIT_WORDS) part += DIGIT_WORDS[w];
    else return null;
  }
  return total + part || null;
}

/**
 * Ovozda raqam SO'Z bilan keladi: «o'n ikkinchi buyurtma qayerda» →
 * «№ 12 qayerda». Bir xonali tartib son tegilmaydi: «mijozning birinchi
 * buyurtmasi» — raqam emas, navbat. «Buyurtma o'n ikki» va «o'n ikki raqamli
 * buyurtma» — har doim raqam. Boshqa matn o'zgarmaydi.
 */
export function spokenOrderToDigits(message: string): string {
  const parts = message.split(/(\s+)/);
  // Juft o'rinlarda so'z, toqlarida bo'shliq.
  const word = (i: number) =>
    foldText(parts[i] ?? '').replace(/[,.;:!?]+$/u, '');
  const isNumber = (w: string) =>
    w === 'yuz' || w === 'ming' || plainNumber(w) in DIGIT_WORDS;
  const at = parts.findIndex(
    (_, i) => i % 2 === 0 && /^(buyurtma|zakaz)/.test(word(i)),
  );
  if (at < 0) return message;
  // Oldida: «o'n ikkinchi buyurtma», «o'n ikki raqamli buyurtma».
  const marked = /^(raqamli|nomerli)$/.test(word(at - 2));
  const last = marked ? at - 4 : at - 2;
  let from = last + 2;
  while (from - 2 >= 0 && isNumber(plainNumber(word(from - 2)))) from -= 2;
  if (from <= last) {
    const words: string[] = [];
    for (let i = from; i <= last; i += 2) words.push(plainNumber(word(i)));
    const value = wordsToNumber(words);
    const ordinal = word(last) !== plainNumber(word(last));
    if (value && (marked || (ordinal && value >= 10))) {
      const suffix = /^(?:buyurtma|zakaz)(ni|ning|ga|dan|da)?/.exec(word(at));
      return [
        ...parts.slice(0, from),
        `№\u00a0${value}`,
        ...(suffix?.[1] ? [' ', suffix[1]] : []),
        ...parts.slice(at + 1),
      ].join('');
    }
    return message;
  }
  // Keyin: «buyurtma o'n ikki qayerda» (sanoq «buyurtma ikki ta» emas).
  let to = at;
  while (to + 2 < parts.length && isNumber(word(to + 2))) to += 2;
  if (to === at || /^(ta|dona|ming|som)$/.test(word(to + 2))) return message;
  const words: string[] = [];
  for (let i = at + 2; i <= to; i += 2) words.push(plainNumber(word(i)));
  const value = wordsToNumber(words);
  return value
    ? [...parts.slice(0, at), `№\u00a0${value}`, ...parts.slice(to + 1)].join(
        '',
      )
    : message;
}
