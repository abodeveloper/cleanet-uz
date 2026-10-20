/**
 * Korxonaning mijozlar uchun qo'shimcha aloqasi (`companies.contact_links`):
 * qo'shimcha telefonlar va ijtimoiy tarmoqlar. Asosiy raqam va manzil —
 * avvalgidek `customer_phone` / `address` ustunlarida.
 *
 * Tarmoqlar — qat'iy maydonlar EMAS, korxona qo'shadigan RO'YXAT
 * (`socials`): har korxonada boshqa tarmoq bor, qat'iy maydonlar esa
 * ko'pchilikda bo'sh turib formani shishirardi. Har tur bir martadan.
 *
 * Havola emas, NOM saqlanadi (`t.me/…`, `instagram.com/…` shu yerda
 * yasaladi): erkin URL qabul qilinsa mijoz botida korxona nomidan istalgan
 * saytga havola chiqib qolardi. Istisno — veb-sayt: u o'zi manzil, lekin
 * faqat domen (+ yo'l) va har doim `https://`.
 */
export const SOCIAL_KINDS = [
  'telegram',
  'instagram',
  'facebook',
  'youtube',
  'tiktok',
  'website',
] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];

export interface SocialLink {
  kind: SocialKind;
  /** Nom (`@` siz) yoki veb-sayt uchun `domen/yo'l`. */
  handle: string;
}

export interface ContactLinks {
  /** Asosiy raqamdan tashqari — `+998XXXXXXXXX`. */
  phones: string[];
  socials: SocialLink[];
}

export const CONTACT_PHONES_MAX = 3;

export const EMPTY_CONTACT_LINKS: ContactLinks = { phones: [], socials: [] };

/** `+998 90 123-45-67`, `901234567` → `+998901234567`; boshqasi rad. */
function normalizePhone(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const digits = v.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  if (digits.length === 9) return `+998${digits}`;
  return null;
}

/** `+998901234567` → `+998 90 123 45 67` (o'qish uchun; Telegram baribir raqam deb taniydi). */
export function prettyPhone(phone: string): string {
  const m = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(phone.replace(/\s/g, ''));
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}

/** `@name`, `host/name`, `https://www.host/@name/?x` → `name`. */
function handleOf(v: unknown, hosts: RegExp, pattern: RegExp): string | null {
  if (typeof v !== 'string') return null;
  const handle = v
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.|m\.)/i, '')
    .replace(hosts, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');
  return pattern.test(handle) ? handle : null;
}

function normalizeWebsite(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const site = v
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(?:\/[\w\-./]*)?$/i.test(
    site,
  ) && site.length <= 120
    ? site.toLowerCase()
    : null;
}

const SOCIAL_RULES: Record<
  SocialKind,
  { normalize: (v: unknown) => string | null; url: (h: string) => string }
> = {
  telegram: {
    normalize: (v) =>
      handleOf(v, /^(t\.me|telegram\.me)\//i, /^[A-Za-z][A-Za-z0-9_]{4,31}$/),
    url: (h) => `https://t.me/${h}`,
  },
  instagram: {
    normalize: (v) =>
      handleOf(
        v,
        /^(instagram\.com|instagr\.am)\//i,
        /^(?!.*\.\.)(?!\.)[A-Za-z0-9._]{1,30}(?<!\.)$/,
      ),
    url: (h) => `https://instagram.com/${h}`,
  },
  facebook: {
    normalize: (v) =>
      handleOf(v, /^(facebook\.com|fb\.com)\//i, /^[A-Za-z0-9.]{5,50}$/),
    url: (h) => `https://facebook.com/${h}`,
  },
  youtube: {
    normalize: (v) =>
      handleOf(v, /^(youtube\.com)\//i, /^[A-Za-z0-9._-]{3,30}$/),
    url: (h) => `https://youtube.com/@${h}`,
  },
  tiktok: {
    normalize: (v) => handleOf(v, /^(tiktok\.com)\//i, /^[A-Za-z0-9._]{2,24}$/),
    url: (h) => `https://www.tiktok.com/@${h}`,
  },
  website: {
    normalize: normalizeWebsite,
    url: (h) => `https://${h}`,
  },
};

export function normalizeSocial(kind: SocialKind, v: unknown): string | null {
  return SOCIAL_RULES[kind].normalize(v);
}

export function socialUrl(link: SocialLink): string {
  return SOCIAL_RULES[link.kind].url(link.handle);
}

/** Ekranda: veb-sayt — domen, qolgani — `@nom`. */
export function socialDisplay(link: SocialLink): string {
  return link.kind === 'website' ? link.handle : `@${link.handle}`;
}

export const isSocialKind = (v: unknown): v is SocialKind =>
  typeof v === 'string' && (SOCIAL_KINDS as readonly string[]).includes(v);

export function sanitizeContactLinks(stored: unknown): ContactLinks {
  const raw =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>)
      : {};
  const phones = Array.isArray(raw.phones)
    ? [...new Set(raw.phones.map(normalizePhone).filter((p): p is string => !!p))]
    : [];
  // Eski shakl (`telegram` / `instagram` maydonlari) — ro'yxatga o'tadi.
  const items: unknown[] = Array.isArray(raw.socials)
    ? raw.socials
    : [
        { kind: 'telegram', handle: raw.telegram },
        { kind: 'instagram', handle: raw.instagram },
      ];
  const seen = new Set<SocialKind>();
  const socials: SocialLink[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const { kind, handle } = item as Record<string, unknown>;
    if (!isSocialKind(kind) || seen.has(kind)) continue;
    const clean = normalizeSocial(kind, handle);
    if (!clean) continue;
    seen.add(kind);
    socials.push({ kind, handle: clean });
  }
  return { phones: phones.slice(0, CONTACT_PHONES_MAX), socials };
}
