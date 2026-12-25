import { createPortal } from 'react-dom';
import { useLayoutEffect, useState } from 'react';
import { ChevronRight, Loader2, X, type LucideIcon } from 'lucide-react';
import { SceneIllustration, type SceneName } from '@/components/illustrations';
import { logoKindFromSize } from '@/modules/customer-app';
import { SnowLayer } from '@/components/snow/SnowLayer';
import { cn } from '@/lib/utils';

/**
 * Mini App'ning dizayn tizimi — «Toza suv» (2026-11-22, foydalanuvchi bilan
 * kelishilgan): asosiy rang — chuqur suv ko'ki yoki korxonaning o'z rangi
 * (logotipdan, `brandTones` — oq matn o'qilsin), «tayyor / to'langan» —
 * yashil, «qarz» — qizil. Gradient, xira dog' va shisha YO'Q: avvalgi
 * moviy-ko'k-binafsha gradient tozalikni emas, «texnologiyani» eslatardi va
 * hamma korxona bir xil ko'rinardi. Boylik — bosqich sahnalari, gilam
 * rasmlari va korxonaning ishlaridan.
 *
 * Rang `.ca-brand` o'ramida (`--ca-accent`) — u korxona ma'lumoti kelgach
 * qo'yiladi; Telegram'dan faqat yorug'/qorong'i rejim olinadi.
 */
const NEUTRAL_ACCENT = '#64748b';
const NEUTRAL_ACCENT_DARK = '#8a9aae';

const THEME_CSS = `
.ca, .ca-brand {
  --accent: var(--ca-accent, #0b72b9);
  --accent-soft: color-mix(in srgb, var(--accent) 11%, transparent);
  --accent-shadow: 0 10px 22px -12px color-mix(in srgb, var(--accent) 65%, transparent);
  --brand: var(--accent);
  --glow: var(--accent-shadow);
}
.ca {
  --bg: #f4f8fb;
  --card: #ffffff;
  --card-2: #eef3f7;
  --text: #0f2233;
  --muted: #5b6b7a;
  --line: rgba(15, 34, 51, 0.08);
  --success: #12a57a;
  --success-soft: rgba(18, 165, 122, 0.12);
  --danger: #d6334a;
  --warning: #c98a12;
  --shadow: 0 10px 26px -16px rgba(11, 60, 100, 0.32), 0 1px 3px rgba(11, 60, 100, 0.05);
  background: var(--bg);
  color: var(--text);
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
.dark .ca, .dark .ca-brand {
  --accent: var(--ca-accent-dark, #3d8fd0);
}
.dark .ca {
  --bg: #0b131c;
  --card: #141f2b;
  --card-2: #1c2a38;
  --text: #ecf2f7;
  --muted: #93a4b4;
  --line: rgba(255, 255, 255, 0.07);
  --success: #2ec795;
  --success-soft: rgba(46, 199, 149, 0.14);
  --danger: #f06b7e;
  --warning: #f0b43c;
  --shadow: 0 10px 26px -16px rgba(0, 0, 0, 0.7);
}
.ca-press { transition: transform 160ms cubic-bezier(.2,.8,.2,1), opacity 160ms; }
.ca-press:active { transform: scale(0.97); }
@keyframes ca-up { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
.ca-up { animation: ca-up 480ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes ca-shimmer { 0% { background-position: -300px 0 } 100% { background-position: 300px 0 } }
.ca-skeleton {
  background: linear-gradient(90deg, var(--card-2) 0%, var(--card) 50%, var(--card-2) 100%);
  background-size: 600px 100%;
  animation: ca-shimmer 1.4s linear infinite;
}
@keyframes ca-pop { 0% { transform: scale(.5); opacity: 0 } 60% { transform: scale(1.08) } 100% { transform: scale(1); opacity: 1 } }
.ca-pop { animation: ca-pop 560ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes ca-dialog { from { opacity: 0; transform: scale(.96) } to { opacity: 1; transform: none } }
.ca-dialog { animation: ca-dialog 180ms ease-out both; }
@keyframes ca-pulse { 0%,100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent) } 50% { box-shadow: 0 0 0 7px transparent } }
.ca-pulse { animation: ca-pulse 2s ease-in-out infinite; }
.ca-scroll::-webkit-scrollbar { display: none; }
.ca-scroll { scrollbar-width: none; }
/* «Orqaga» qatori (brauzer). Rangli sarlavha (Hero) bor ekranda — uning bo'sh
   tepa qismi ustida, sarlavha rangida. Sarlavhasiz ekranda (yuborildi,
   topilmadi, xato) — oqimda, sahifa rangida: ilgari u ham ustma-ust turardi va
   rasm/matnni yopardi (egasi, 2026-12-02). */
.ca-backbar { background: var(--bg); }
.ca-backbar > button { background: var(--card); color: var(--text); box-shadow: var(--shadow); }
.ca:has(.ca-hero) .ca-backbar { background: var(--brand); margin-bottom: -4rem; }
.ca:has(.ca-hero) .ca-backbar > button { background: rgba(0, 0, 0, .2); color: #fff; box-shadow: none; }
/* Ekranda yolg'iz holat (topilmadi, yuborildi, xato) — ko'rinadigan joyning o'rtasida. */
.ca-center { min-height: calc(100dvh - var(--ca-bar-h, 0px)); }
@media (min-width: 640px) {
  .ca-desk {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background:
      radial-gradient(1200px 600px at 50% -10%, color-mix(in srgb, var(--ca-accent, #0b72b9) 14%, transparent), transparent),
      #e9eef2;
  }
  .dark .ca-desk { background: #070c12; }
  .ca-device {
    position: relative;
    width: 420px;
    height: min(900px, calc(100dvh - 48px));
    min-height: 0;
    border-radius: 36px;
    overflow: hidden;
    transform: translateZ(0);
    box-shadow: 0 40px 80px -30px rgba(11, 40, 70, 0.45), 0 0 0 1px rgba(15, 34, 51, 0.08);
  }
  .dark .ca-device { box-shadow: 0 40px 80px -30px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.08); }
  .ca-device-scroll { height: 100%; overflow-y: auto; overscroll-behavior: contain; }
  .ca-device .min-h-dvh { min-height: 100%; }
  .ca-device .ca-center { min-height: calc(100% - var(--ca-bar-h, 0px)); }
}
@media (prefers-reduced-motion: reduce) {
  .ca-up, .ca-pop, .ca-dialog, .ca-pulse, .ca-skeleton { animation: none; }
}
`;

/**
 * `framed` — oddiy brauzer (Telegram emas): keng ekranda Kabinet o'rtada
 * TELEFON kartasi bo'lib turadi (ilgari kontent o'rtada tor ustun, yashil
 * sarlavha esa butun ekran eniga cho'zilardi). Karta `transform` li — ichidagi
 * `fixed` (pastki menyu, oynalar, `ScreenPortal`) ekranga emas, kartaga
 * bog'lanadi; aylanish ichki qatlamda. Tor ekranda va Telegram'da — avvalgidek.
 */
export function ThemeRoot({
  children,
  framed = false,
  accent,
}: {
  children: React.ReactNode;
  framed?: boolean;
  /**
   * Korxona rangi (yuklanish paytida ham). Noma'lum bo'lsa — BETARAF kulrang:
   * standart ko'k ko'rsatilsa, korxona rangi kelganda «sakrardi».
   */
  accent?: { accent: string; accentDark: string };
}) {
  const style = {
    ['--ca-accent' as string]: accent?.accent ?? NEUTRAL_ACCENT,
    ['--ca-accent-dark' as string]: accent?.accentDark ?? NEUTRAL_ACCENT_DARK,
  };
  if (!framed) {
    return (
      <div className="ca min-h-dvh" style={style}>
        <style>{THEME_CSS}</style>
        {children}
      </div>
    );
  }
  return (
    <div className="ca-desk" style={style}>
      <style>{THEME_CSS}</style>
      <div className="ca ca-device min-h-dvh">
        <div className="ca-device-scroll ca-scroll">{children}</div>
      </div>
    </div>
  );
}

/** Kechikib paydo bo'lish — bloklar ketma-ket «oqib» chiqadi. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <div className={cn('ca-up', className)} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/**
 * Sarlavha — asosiy rangda, pastda yumshoq to'lqin.
 * Ostidagi kartani yuqoriga «suzdirish» uchun pastki joy katta.
 */
export function Hero({
  children,
  className,
  image,
  snow,
}: {
  children: React.ReactNode;
  className?: string;
  /** Bayram qori — faqat bosh sahifada (`useSnowing`). */
  snow?: boolean;
  /** Fon rasmi (korxona ishi) — brend rangi ostida ko'rinib turadi. */
  image?: string | null;
}) {
  return (
    <div
      // Brauzerda «Orqaga» tugmasi sarlavha ustida turadi — unga joy (`--ca-hero-top`).
      className={cn('ca-hero relative isolate overflow-hidden px-5 pb-20 pt-[var(--ca-hero-top,1.5rem)] text-white', className)}
      style={{ background: 'var(--brand)' }}
    >
      {image ? (
        <>
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" aria-hidden />
          <span className="absolute inset-0" style={{ background: 'var(--brand)', opacity: 0.88 }} />
        </>
      ) : null}
      {snow ? <SnowLayer place="hero" className="text-white/70 dark:text-white/70" /> : null}
      <svg
        className="pointer-events-none absolute inset-x-0 -bottom-px h-10 w-full text-(--bg)"
        viewBox="0 0 390 40"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path fill="currentColor" d="M0 22 C 60 6, 120 6, 195 20 S 330 36, 390 18 L 390 40 L 0 40 Z" />
      </svg>
      <div className="relative mx-auto max-w-lg">{children}</div>
    </div>
  );
}

export function Card({
  children,
  className,
  style,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
}) {
  const cls = cn(
    'rounded-[18px] bg-(--card) p-5 shadow-(--shadow)',
    onClick && 'ca-press block w-full text-left',
    className,
  );
  return onClick ? (
    <button type="button" className={cls} style={style} onClick={onClick}>
      {children}
    </button>
  ) : (
    <div className={cls} style={style}>
      {children}
    </div>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between px-1">
      <h2 className="text-[19px] font-bold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

/** Rangli gradient ikonka — har amalga o'z rangi. */
export const GRADIENTS = {
  blue: 'linear-gradient(135deg,#38bdf8,#3b82f6)',
  violet: 'linear-gradient(135deg,#a78bfa,#7c3aed)',
  green: 'linear-gradient(135deg,#34d399,#059669)',
  orange: 'linear-gradient(135deg,#fbbf24,#f97316)',
  pink: 'linear-gradient(135deg,#fb7185,#e11d48)',
  teal: 'linear-gradient(135deg,#2dd4bf,#0891b2)',
  slate: 'linear-gradient(135deg,#94a3b8,#475569)',
  telegram: 'linear-gradient(135deg,#37aee2,#1e88c8)',
  instagram: 'linear-gradient(135deg,#f9a03f,#e1306c 55%,#8a3ab9)',
  facebook: 'linear-gradient(135deg,#4b8ef7,#1666e0)',
  youtube: 'linear-gradient(135deg,#ff5a52,#d60000)',
  tiktok: 'linear-gradient(135deg,#25f4ee,#111827 45%,#fe2c55)',
} as const;

type GlyphProps = { size?: number | string; strokeWidth?: number | string };

/** Ikonka o'rami ohanglari — och fon ustida bir rangli ikonka. */
const TONES = {
  brand: { bg: 'var(--accent-soft)', fg: 'var(--accent)' },
  green: { bg: 'var(--success-soft)', fg: 'var(--success)' },
  amber: { bg: 'rgba(245,158,11,.14)', fg: '#d97706' },
  red: { bg: 'rgba(244,63,94,.12)', fg: '#e11d48' },
  slate: { bg: 'var(--card-2)', fg: 'var(--muted)' },
} as const;
export type IconTone = keyof typeof TONES;

/**
 * Ikonka o'rami — VAZMIN: och fon + bir rangli ikonka. Ilgari har amalga
 * boshqa rangli gradient va og'ir soya berilardi, emoji ham shu o'ramda
 * turardi — foydalanuvchi «bachkana» degan. To'liq rangli fon (`solid`)
 * faqat haqiqiy BREND rangi uchun (ijtimoiy tarmoqlar).
 */
export function IconBadge({
  icon: Icon,
  emoji,
  tone = 'brand',
  solid,
  size = 44,
}: {
  icon?: LucideIcon | React.ComponentType<GlyphProps>;
  /** Illyustratsiya (gilam, ko'rpa, holat) — och fon ustida. */
  emoji?: string;
  tone?: IconTone;
  solid?: string;
  size?: number;
}) {
  const t = TONES[tone];
  return (
    <span
      className="relative flex shrink-0 items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: solid ?? t.bg,
        color: solid ? '#fff' : t.fg,
        fontSize: Math.round(size * 0.52),
      }}
    >
      {emoji ? (
        <span aria-hidden>{emoji}</span>
      ) : Icon ? (
        <Icon size={Math.round(size * 0.46)} strokeWidth={2} />
      ) : null}
    </span>
  );
}

/** Ro'yxat qatori — kartaning ichida. */
export function Row({
  before,
  title,
  subtitle,
  after,
  chevron,
  onClick,
  href,
  className,
}: {
  before?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  after?: React.ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      {before}
      {/* Matn ikonka balandligida (40px) o'rtada — bir qatorli sarlavha ikonka bilan
          tekis; uzun izoh pastga o'sadi, ikonka va o'ng tomon esa BIRINCHI qatorda
          qoladi. Ilgari `items-center` edi: ikki qatorli izohda ikonka va tugma
          matn o'rtasiga «tushib» qolardi — egasi «xunuk» degan (2026-12-01). */}
      <span className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
        <span className="block text-[15.5px] font-semibold leading-snug">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block text-[13px] leading-snug text-(--muted)">{subtitle}</span>
        ) : null}
      </span>
      {after ? <span className="flex min-h-10 shrink-0 items-center text-right">{after}</span> : null}
      {chevron ? (
        <span className="flex h-10 shrink-0 items-center">
          <ChevronRight className="size-5 text-(--muted) opacity-60" />
        </span>
      ) : null}
    </>
  );
  const cls = cn(
    'flex w-full items-start gap-3.5 py-3 text-left',
    (onClick || href) && 'ca-press',
    className,
  );
  if (href) return <a href={href} className={cls}>{body}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function Divider() {
  return <div className="h-px bg-(--line)" />;
}

/** Progress halqasi — buyurtma qayerda ekanini bir qarashda. */
export function ProgressRing({
  value,
  size = 64,
  stroke = 7,
  children,
  light,
}: {
  value: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
  /** Gradient fon ustida — oq halqa. */
  light?: boolean;
}) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const id = `ca-ring-${size}-${light ? 'l' : 'd'}`;
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={light ? '#ffffff' : 'var(--accent)'} />
            <stop offset="100%" stopColor={light ? '#ffffff' : 'var(--accent)'} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke={light ? 'rgba(255,255,255,.25)' : 'var(--card-2)'}
        />
        <circle
          className="ca-ring"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke={`url(#${id})`}
          strokeDasharray={len}
          strokeDashoffset={len * (1 - Math.max(0.04, Math.min(1, value)))}
          style={{ ['--ca-ring-len' as string]: `${len}` }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children}</span>
    </span>
  );
}

export function Chip({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'danger' | 'warning' | 'brand' | 'glass';
  className?: string;
}) {
  const styles: Record<string, React.CSSProperties> = {
    neutral: { background: 'var(--card-2)', color: 'var(--muted)' },
    success: { background: 'var(--success-soft)', color: 'var(--success)' },
    danger: { background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' },
    warning: { background: 'color-mix(in srgb, var(--warning) 14%, transparent)', color: 'var(--warning)' },
    brand: { background: 'var(--accent-soft)', color: 'var(--accent)' },
    glass: { background: 'rgba(255,255,255,.2)', color: '#fff' },
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold',
        className,
      )}
      style={styles[tone]}
    >
      {children}
    </span>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  busy,
  variant = 'brand',
  className,
  href,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  variant?: 'brand' | 'soft' | 'white';
  className?: string;
  href?: string;
}) {
  const style: React.CSSProperties =
    variant === 'brand'
      ? { background: 'var(--accent)', color: '#fff', boxShadow: 'var(--accent-shadow)' }
      : variant === 'white'
        ? { background: '#fff', color: 'var(--accent)', boxShadow: '0 10px 24px -12px rgba(0,0,0,.35)' }
        : { background: 'var(--card-2)', color: 'var(--text)' };
  const cls = cn(
    'ca-press flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] text-[16px] font-bold disabled:opacity-50',
    className,
  );
  const inner = (
    <>
      {busy ? <Loader2 className="size-5 animate-spin" /> : null}
      {children}
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls} style={style}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" disabled={disabled || busy} onClick={onClick} className={cls} style={style}>
      {inner}
    </button>
  );
}

/**
 * Bo'sh holat — rasm (shu bo'limning buyumi), sarlavha, bir qator izoh va
 * kerak bo'lsa BITTA amal. Yolg'iz kulrang jumla «sahifa buzilgan» bo'lib
 * ko'rinardi (foydalanuvchi: «not found'larni ham chiroyli qil»).
 */
export function EmptyCard({
  scene,
  title,
  text,
  action,
  bare,
}: {
  scene: SceneName;
  title: string;
  text?: string;
  action?: { label: string; onClick: () => void };
  /** Karta foni yo'q — butun ekran holati uchun. */
  bare?: boolean;
}) {
  const body = (
    <div className="flex flex-col items-center px-3 py-6 text-center">
      <SceneIllustration scene={scene} blob={false} className="w-full max-w-[220px]" />
      <p className="mt-2 text-[18px] font-extrabold tracking-tight">{title}</p>
      {text ? <p className="mt-1.5 max-w-[300px] text-[14px] leading-snug text-(--muted)">{text}</p> : null}
      {action ? (
        <PrimaryButton className="mt-5 h-12 max-w-[260px]" onClick={action.onClick}>
          {action.label}
        </PrimaryButton>
      ) : null}
    </div>
  );
  return bare ? body : <Card className="p-2">{body}</Card>;
}

/** Butun ekran «topilmadi» — rasm va bitta amal (yolg'iz matn emas). */
export function NotFoundState({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="ca-center mx-auto flex max-w-lg items-center px-4 pb-16">
      <div className="w-full">
        <EmptyCard bare scene="notFound" title={title} text={text} action={action} />
      </div>
    </div>
  );
}

/** Pastda suzuvchi asosiy amal — ostidagi kontent so'nib qoladi. */
export function FloatingAction({ children }: { children: React.ReactNode }) {
  return (
    <ScreenPortal>
      <div
        className="fixed inset-x-0 bottom-0 z-30 px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-8"
        style={{ background: 'linear-gradient(to top, var(--bg) 55%, transparent)' }}
      >
        <div className="mx-auto max-w-lg">{children}</div>
      </div>
    </ScreenPortal>
  );
}

export function Segmented<V extends string>({
  value,
  options,
  onChange,
}: {
  value: V;
  options: { value: V; label: React.ReactNode }[];
  onChange: (v: V) => void;
}) {
  return (
    // Tugmalar matniga qarab kengayadi (`flex-auto`): teng ustunlarda uzun
    // «Tugallangan 2» tor telefonda «Tugallangan :» bo'lib kesilardi, qisqa
    // «Faol 1» esa bo'sh joyni egallab turardi (egasi, 2026-12-02).
    <div className="flex gap-1 rounded-[14px] bg-(--card) p-1.5 shadow-(--shadow)">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className="ca-press min-w-0 flex-auto truncate whitespace-nowrap rounded-[13px] px-2 py-2.5 text-[14px] font-semibold transition-colors"
            style={on ? { background: 'var(--accent)', color: '#fff' } : { color: 'var(--muted)' }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('ca-skeleton rounded-2xl', className)} />;
}

export function ScreenSkeleton() {
  return (
    <div>
      <div className="h-56" style={{ background: 'var(--brand)', opacity: 0.85 }} />
      <div className="-mt-12 space-y-4 px-5">
        <Skeleton className="h-36 rounded-[18px]" />
        <Skeleton className="h-24 rounded-[18px]" />
        <Skeleton className="h-44 rounded-[18px]" />
      </div>
    </div>
  );
}

/**
 * Korxona logotipi sarlavhada — doim OQ taglikda (har rangdagi logotip har
 * sarlavha rangida ko'rinsin). Ikki xil logotip bor: faqat belgi — yonida
 * korxona nomi yoziladi; nomi yozilgan (keng) — nom qayta yozilmaydi.
 * Rahbar tanlamagan bo'lsa (`auto`) — rasm shaklidan. Logotip yo'q — faqat nom.
 */
export function BrandLogo({
  name,
  src,
  kind = 'auto',
  size = 40,
}: {
  name: string;
  src?: string | null;
  kind?: 'auto' | 'mark' | 'wordmark';
  size?: number;
}) {
  const [auto, setAuto] = useState<'mark' | 'wordmark'>('mark');
  const [broken, setBroken] = useState(false);
  const shape = kind === 'auto' ? auto : kind;
  const nameText = (
    <span className="line-clamp-2 min-w-0 text-[16px] font-extrabold leading-tight tracking-tight text-white">{name}</span>
  );
  if (!src || broken) return nameText;
  const img = (
    <img
      src={src}
      alt={name}
      onLoad={(e) =>
        setAuto(logoKindFromSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight))
      }
      onError={() => setBroken(true)}
      className="block object-contain"
      style={shape === 'wordmark' ? { height: size - 14, maxWidth: 170 } : { width: size - 10, height: size - 10 }}
    />
  );
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        className="flex shrink-0 items-center justify-center bg-white"
        style={{
          height: size,
          minWidth: size,
          borderRadius: Math.round(size * 0.3),
          padding: shape === 'wordmark' ? '0 10px' : 0,
        }}
      >
        {img}
      </span>
      {shape === 'mark' ? nameText : null}
    </span>
  );
}

/** Bosqichlardan foiz — halqa uchun (yopilgan buyurtma — 100%). */
export function stageProgress(stages: { state: 'done' | 'current' | 'todo' }[]): number {
  if (!stages.length) return 0;
  const done = stages.filter((s) => s.state === 'done').length;
  const current = stages.some((s) => s.state === 'current') ? 0.5 : 0;
  return (done + current) / stages.length;
}

/**
 * Ekranga bog'lanadigan (`fixed`) narsa — sahifa ILDIZIGA chiziladi.
 * Kabinet bloklari `Reveal` (`ca-up`) animatsiyasi bilan chiqadi: Chrome /
 * Telegram transform animatsiyasi bor blok ichidagi `fixed` ni ekranga
 * emas, o'sha blokka bog'laydi (animatsiya tugagach ham). Oyna, suzuvchi
 * tugma va to'liq ekranli tahrir SHU orqali chizilsin. Mavzu ranglari
 * `.ca-brand` da — manzil chizilgandan KEYIN topiladi (birinchi chizishda u
 * hali DOM'da yo'q, oyna mavzusiz `body` ga tushardi).
 */
export function ScreenPortal({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<Element | null>(null);
  useLayoutEffect(() => {
    setTarget(document.querySelector('.ca-brand') ?? document.querySelector('.ca') ?? document.body);
  }, []);
  return target ? createPortal(children, target) : null;
}

/** O'chirgich (switch) — yoqiq/o'chiq sozlama. Bosiladigan qator emas. */
export function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60"
      style={{ background: checked ? 'var(--accent)' : 'color-mix(in srgb, var(--muted) 38%, transparent)' }}
    >
      <span
        className="absolute top-0.5 size-6 rounded-full bg-white shadow transition-all"
        style={{ left: checked ? 'calc(100% - 1.625rem)' : '0.125rem' }}
      />
    </button>
  );
}

/**
 * Markazdagi oyna — kod kiritish va kirish kabi bitta ishli qisqa oqim
 * (2026-11-28, rahbar: «pastda juda qisilib qolyapti»). Pastdan chiquvchi
 * varaq klaviatura ochilganda kod maydoni va tugmalarni ekran chetiga
 * siqib qo'yardi; markazda oyna klaviatura ustida to'liq turadi. Uzun
 * tanlov ro'yxatlari — `BottomSheet` da qoladi.
 */
export function CenterSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <ScreenPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ height: 'var(--tg-viewport-height, 100dvh)' }}
        role="dialog"
        aria-modal
      >
        <button type="button" aria-label="close" className="absolute inset-0 bg-black/45" onClick={onClose} />
        <div className="ca-dialog relative max-h-full w-full max-w-[400px] overflow-y-auto rounded-[22px] bg-(--card) px-5 pb-5 pt-5 shadow-(--shadow)">
          {/* Yopish — ko'rinadigan ✕ (fonni bosish ko'pchilikka ko'rinmaydi). */}
          <button
            type="button"
            onClick={onClose}
            aria-label="close"
            className="ca-press absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-(--card-2) text-(--muted)"
          >
            <X className="size-[18px]" />
          </button>
          {children}
        </div>
      </div>
    </ScreenPortal>
  );
}

/**
 * Pastdan chiqadigan oyna — sahifa ILDIZIGA chiziladi (portal). Kartalar
 * `transform` bilan jonlantiriladi, ichidagi `fixed` esa ekranga emas,
 * kartaga bog'lanib qolardi: oyna kartaga «qo'shilib» chiqar, orqa fon
 * xiralashmasdi. Mavzu ranglari `.ca-brand` da — portal ham o'sha yerga.
 */
/**
 * Pastki oyna sarlavhasi + o'ngda yopish (✕). Fonni bosib yopish ko'pchilikka
 * ko'rinmaydi — egasi «x tugmasi yo'q» degan (2026-12-02).
 */
export function SheetHeader({
  title,
  text,
  icon: Icon,
  onClose,
}: {
  title: React.ReactNode;
  text?: React.ReactNode;
  /** Sarlavha oldidagi belgi (masalan til oynasida 🌐). */
  icon?: LucideIcon;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center gap-3 pb-2">
      {Icon ? (
        <span
          className="ml-1 flex size-9 shrink-0 items-center justify-center rounded-full"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Icon className="size-[18px]" />
        </span>
      ) : null}
      <div className="min-w-0 flex-1 px-1">
        <p className="text-[17px] font-extrabold leading-snug">{title}</p>
        {text ? <p className="pt-0.5 text-[13px] leading-snug text-(--muted)">{text}</p> : null}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="close"
        className="ca-press -mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-(--card-2) text-(--muted)"
      >
        <X className="size-[18px]" />
      </button>
    </div>
  );
}

export function BottomSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <ScreenPortal>
    <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal>
      <button type="button" aria-label="close" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="ca-up relative mx-auto w-full max-w-lg rounded-t-[22px] bg-(--card) px-4 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 shadow-(--shadow)">
        <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-(--line)" />
        {children}
      </div>
    </div>
    </ScreenPortal>
  );
}
