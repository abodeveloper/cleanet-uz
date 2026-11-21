import { useState } from 'react';
import {
  CalendarClock,
  PhoneCall,
  PhoneMissed,
  Send as TelegramGlyph,
} from 'lucide-react';
import { InstagramGlyph } from '@/components/common/social-icons';
import { cn } from '@/lib/utils';

/**
 * Murojaat egasining avatari — rasm yoki ismning bosh harfi, pastki o'ng
 * burchakda KANAL belgisi (Instagram, Telegram, qo'ng'iroq). Ro'yxat, doska,
 * ish joyi va «Qo'ng'iroq keldi» oynasi bitta ko'rinishni ishlatadi.
 * Rang faqat kichik kanal belgisida (brend rangi) — avatarning o'zi neytral.
 */
export function LeadAvatar({
  name,
  src,
  source,
  size = 'md',
}: {
  name: string | null;
  src?: string | null;
  source: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [broken, setBroken] = useState(false);
  const box = size === 'lg' ? 'size-12 text-base' : size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm';
  const badge = size === 'sm' ? 'size-3.5 [&_svg]:size-2' : 'size-[18px] [&_svg]:size-2.5';
  const letter = initialOf(name);
  const ch = channelOf(source);
  return (
    <span className={cn('relative inline-flex shrink-0', box)}>
      {src && !broken ? (
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="size-full rounded-full object-cover"
        />
      ) : (
        <span className="flex size-full items-center justify-center rounded-full bg-gradient-to-br from-muted to-muted/60 font-semibold text-foreground/70 ring-1 ring-border/60">
          {letter ?? <ch.Icon className="size-4 text-muted-foreground" />}
        </span>
      )}
      <span
        aria-hidden
        className={cn(
          'absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full text-white ring-2 ring-background',
          badge,
          ch.tone,
        )}
      >
        <ch.Icon />
      </span>
    </span>
  );
}

function initialOf(name: string | null): string | null {
  const s = name?.trim();
  if (!s) return null;
  const ch = s.replace(/^[@+]/, '').charAt(0);
  // Raqam bilan boshlansa (telefon) — harf yo'q, kanal ikonkasi chiqadi.
  return /\p{L}/u.test(ch) ? ch.toUpperCase() : null;
}

function channelOf(source: string): {
  Icon: React.ComponentType<{ className?: string }>;
  tone: string;
} {
  if (source === 'instagram')
    return { Icon: InstagramGlyph, tone: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af]' };
  if (source === 'telegram' || source === 'bot_chat')
    return { Icon: TelegramGlyph, tone: 'bg-[#2aabee]' };
  if (source === 'missed_call') return { Icon: PhoneMissed, tone: 'bg-amber-500' };
  if (source === 'outreach') return { Icon: CalendarClock, tone: 'bg-slate-500' };
  return { Icon: PhoneCall, tone: 'bg-primary' };
}
