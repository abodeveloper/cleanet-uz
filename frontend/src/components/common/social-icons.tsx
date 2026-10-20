import { Globe, Music2, Send, type LucideIcon } from 'lucide-react';
import type { SocialKind } from '@/modules/auth/schemas/contact-links-form';

/**
 * Ijtimoiy tarmoq ikonkalari — sozlamalar va mijoz «Kabinet»i ulashadi.
 * lucide'da brend ikonkalari yo'q, shuning uchun Instagram, Facebook va
 * YouTube shu yerda chiziladi — lucide uslubida (chiziq, yumaloq uch).
 */
type GlyphProps = { size?: number | string; strokeWidth?: number | string; className?: string };
export type SocialIcon = LucideIcon | ((props: GlyphProps) => React.ReactElement);

function Glyph({ size = 24, strokeWidth = 2, className, children }: GlyphProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function InstagramGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </Glyph>
  );
}

export function FacebookGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V9H6.5v3.5H9V21h3.5v-8.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z" />
    </Glyph>
  );
}

export function YoutubeGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <rect x="2.5" y="5" width="19" height="14" rx="4" />
      <path d="m10 9.5 5 2.5-5 2.5z" fill="currentColor" />
    </Glyph>
  );
}

export const SOCIAL_ICON: Record<SocialKind, SocialIcon> = {
  telegram: Send,
  instagram: InstagramGlyph,
  facebook: FacebookGlyph,
  youtube: YoutubeGlyph,
  tiktok: Music2,
  website: Globe,
};

/** Brend nomlari tarjima qilinmaydi; veb-sayt — `null` (i18n kalitidan). */
export const SOCIAL_BRAND: Record<SocialKind, string | null> = {
  telegram: 'Telegram',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  website: null,
};

/** Kiritish namunasi — har tarmoqda o'z shakli. */
export const SOCIAL_PLACEHOLDER: Record<SocialKind, string> = {
  telegram: '@navoiy_gilam',
  instagram: '@navoiy.gilam',
  facebook: 'facebook.com/navoiy.gilam',
  youtube: '@navoiygilam',
  tiktok: '@navoiy.gilam',
  website: 'navoiy-gilam.uz',
};
