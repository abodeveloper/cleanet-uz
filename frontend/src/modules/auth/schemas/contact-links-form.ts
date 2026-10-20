import type { CompanySettingsFormData } from './auth.schema';

/**
 * Korxonaning qo'shimcha aloqasi (telefonlar, ijtimoiy tarmoqlar) — forma
 * shakli va yuborish. Sof fayl: web va mobil BITTA funksiyadan o'qiydi,
 * aks holda mobil saqlash bu maydonlarni bo'shatib yuborardi.
 *
 * Nom qoidalari backend `common/settings/contact-links.ts` bilan bir xil:
 * u yerda yakuniy tozalash, bu yerda faqat oldindan xato ko'rsatish.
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

export interface ContactLinksDto {
  phones: string[];
  socials: { kind: SocialKind; handle: string }[];
}

export const CONTACT_PHONES_MAX = 3;

function handleOf(v: string, hosts: RegExp): string {
  return v
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.|m\.)/i, '')
    .replace(hosts, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');
}

const RULES: Record<SocialKind, (v: string) => string | null> = {
  telegram: (v) => {
    const h = handleOf(v, /^(t\.me|telegram\.me)\//i);
    return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(h) ? h : null;
  },
  instagram: (v) => {
    const h = handleOf(v, /^(instagram\.com|instagr\.am)\//i);
    return /^(?!.*\.\.)(?!\.)[A-Za-z0-9._]{1,30}(?<!\.)$/.test(h) ? h : null;
  },
  facebook: (v) => {
    const h = handleOf(v, /^(facebook\.com|fb\.com)\//i);
    return /^[A-Za-z0-9.]{5,50}$/.test(h) ? h : null;
  },
  youtube: (v) => {
    const h = handleOf(v, /^(youtube\.com)\//i);
    return /^[A-Za-z0-9._-]{3,30}$/.test(h) ? h : null;
  },
  tiktok: (v) => {
    const h = handleOf(v, /^(tiktok\.com)\//i);
    return /^[A-Za-z0-9._]{2,24}$/.test(h) ? h : null;
  },
  website: (v) => {
    const site = v
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '');
    return site.length <= 120 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(?:\/[\w\-./]*)?$/i.test(site)
      ? site.toLowerCase()
      : null;
  },
};

/** `@nom`, havola → nom (veb-saytda domen); yaroqsiz bo'lsa `null`. */
export function normalizeSocial(kind: SocialKind, value: string): string | null {
  return RULES[kind](value);
}

/** Ekranda: veb-sayt — domen, qolgani — `@nom`. */
export function socialDisplay(kind: SocialKind, handle: string): string {
  return kind === 'website' ? handle : `@${handle}`;
}

export function readContactLinksForm(
  stored?: Partial<ContactLinksDto> | null,
): CompanySettingsFormData['contactLinks'] {
  return {
    phones: stored?.phones ?? [],
    socials: (stored?.socials ?? []).map((s) => ({
      kind: s.kind,
      value: socialDisplay(s.kind, s.handle),
    })),
  };
}

export function serializeContactLinksForm(
  form: CompanySettingsFormData['contactLinks'],
): ContactLinksDto {
  return {
    phones: form.phones.map((p) => p.trim()).filter(Boolean),
    socials: form.socials.flatMap((s) => {
      const handle = normalizeSocial(s.kind, s.value);
      return handle ? [{ kind: s.kind, handle }] : [];
    }),
  };
}
