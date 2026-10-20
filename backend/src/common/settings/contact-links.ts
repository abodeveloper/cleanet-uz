/**
 * Korxonaning mijozlar uchun qo'shimcha aloqasi (`companies.contact_links`):
 * qo'shimcha telefonlar, Telegram va Instagram. Asosiy raqam va manzil —
 * avvalgidek `customer_phone` / `address` ustunlarida.
 *
 * Saqlashda ham, o'qishda ham `sanitizeContactLinks` dan o'tadi. Havola
 * emas, FAQAT foydalanuvchi nomi saqlanadi (`t.me/…`, `instagram.com/…`
 * shu yerda yasaladi): erkin URL qabul qilinsa mijoz botida korxona nomidan
 * istalgan saytga havola chiqib qolardi.
 */
export interface ContactLinks {
  /** Asosiy raqamdan tashqari — `+998XXXXXXXXX`. */
  phones: string[];
  /** Telegram foydalanuvchi nomi (`@` siz). */
  telegram: string | null;
  /** Instagram foydalanuvchi nomi (`@` siz). */
  instagram: string | null;
}

export const CONTACT_PHONES_MAX = 3;

export const EMPTY_CONTACT_LINKS: ContactLinks = {
  phones: [],
  telegram: null,
  instagram: null,
};

/** `+998 90 123-45-67`, `901234567` → `+998901234567`; boshqasi rad. */
function normalizePhone(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const digits = v.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  if (digits.length === 9) return `+998${digits}`;
  return null;
}

/** `@name`, `t.me/name`, `https://instagram.com/name/` → `name`. */
function handleOf(v: unknown, hosts: RegExp, pattern: RegExp): string | null {
  if (typeof v !== 'string') return null;
  const handle = v
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(hosts, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');
  return pattern.test(handle) ? handle : null;
}

export function normalizeTelegramHandle(v: unknown): string | null {
  return handleOf(v, /^(t\.me|telegram\.me)\//i, /^[A-Za-z][A-Za-z0-9_]{4,31}$/);
}

export function normalizeInstagramHandle(v: unknown): string | null {
  return handleOf(
    v,
    /^(instagram\.com|instagr\.am)\//i,
    /^(?!.*\.\.)(?!\.)[A-Za-z0-9._]{1,30}(?<!\.)$/,
  );
}

export function sanitizeContactLinks(stored: unknown): ContactLinks {
  const raw =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>)
      : {};
  const phones = Array.isArray(raw.phones)
    ? [...new Set(raw.phones.map(normalizePhone).filter((p): p is string => !!p))]
    : [];
  return {
    phones: phones.slice(0, CONTACT_PHONES_MAX),
    telegram: normalizeTelegramHandle(raw.telegram),
    instagram: normalizeInstagramHandle(raw.instagram),
  };
}

export const telegramUrl = (handle: string) => `https://t.me/${handle}`;
export const instagramUrl = (handle: string) => `https://instagram.com/${handle}`;
