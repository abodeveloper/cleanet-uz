import type { CompanySettingsFormData } from './auth.schema';

/**
 * Korxonaning qo'shimcha aloqasi (telefonlar, Telegram, Instagram) — forma
 * shakli va yuborish. Sof fayl: web va mobil BITTA funksiyadan o'qiydi,
 * aks holda mobil saqlash bu maydonlarni bo'shatib yuborardi.
 *
 * Nom qoidalari backend `common/settings/contact-links.ts` bilan bir xil:
 * u yerda yakuniy tozalash, bu yerda faqat oldindan xato ko'rsatish.
 */
export interface ContactLinksDto {
  phones: string[];
  telegram: string | null;
  instagram: string | null;
}

export const CONTACT_PHONES_MAX = 3;

function handleOf(v: string, hosts: RegExp): string {
  return v
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(hosts, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');
}

/** `@name`, `t.me/name` → `name`; yaroqsiz bo'lsa `null`. */
export function telegramHandle(v: string): string | null {
  const h = handleOf(v, /^(t\.me|telegram\.me)\//i);
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(h) ? h : null;
}

export function instagramHandle(v: string): string | null {
  const h = handleOf(v, /^(instagram\.com|instagr\.am)\//i);
  return /^(?!.*\.\.)(?!\.)[A-Za-z0-9._]{1,30}(?<!\.)$/.test(h) ? h : null;
}

export function readContactLinksForm(
  stored?: Partial<ContactLinksDto> | null,
): CompanySettingsFormData['contactLinks'] {
  return {
    phones: stored?.phones ?? [],
    telegram: stored?.telegram ? `@${stored.telegram}` : '',
    instagram: stored?.instagram ? `@${stored.instagram}` : '',
  };
}

export function serializeContactLinksForm(
  form: CompanySettingsFormData['contactLinks'],
): ContactLinksDto {
  return {
    phones: form.phones.map((p) => p.trim()).filter(Boolean),
    telegram: form.telegram.trim() ? telegramHandle(form.telegram) : null,
    instagram: form.instagram.trim() ? instagramHandle(form.instagram) : null,
  };
}
