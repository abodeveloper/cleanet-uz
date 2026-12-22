import { toLatin } from '../../driver-tracking/geo-place-rules';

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
