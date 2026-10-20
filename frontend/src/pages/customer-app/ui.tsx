import { ChevronRight, Loader2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Mini App'ning dizayn tizimi — zamonaviy mobil ilova darajasida.
 *
 * Yo'nalish (foydalanuvchi bilan kelishilgan): «boy, chiroyli, bugungi kun
 * talablariga javob beradigan» — Telegram ekranlarining nusxasi EMAS
 * (ikkinchi variant shunday edi va rad etilgan), xodim interfeysining oddiy
 * kartalari ham EMAS (birinchi variant, «juda sodda»). Asos — suv va
 * tozalik: moviy → ko'k → binafsha gradient, shisha kartalar, yumshoq
 * soyalar, progress halqasi, chek ko'rinishidagi hisob.
 *
 * Telegram'dan faqat yorug'/qorong'i rejim olinadi (`colorScheme`).
 */
const THEME_CSS = `
.ca {
  --bg: #f3f6fc;
  --card: #ffffff;
  --card-2: #f1f4fa;
  --text: #0f172a;
  --muted: #64748b;
  --line: rgba(15, 23, 42, 0.07);
  --b1: #06b6d4;
  --b2: #3b82f6;
  --b3: #7c3aed;
  --brand: linear-gradient(135deg, var(--b1) 0%, var(--b2) 48%, var(--b3) 100%);
  --success: #10b981;
  --danger: #f43f5e;
  --warning: #f59e0b;
  --shadow: 0 10px 30px -14px rgba(30, 58, 138, 0.28), 0 2px 6px -2px rgba(30, 58, 138, 0.06);
  --glow: 0 14px 34px -10px rgba(59, 130, 246, 0.55);
  /* Tugma va tanlov — BITTA tekis rang. Gradient faqat sarlavha foni
     (brend): hamma joyda gradient bachkana ko'rinardi. */
  --accent: #2563eb;
  --accent-soft: rgba(37, 99, 235, 0.1);
  --accent-shadow: 0 8px 20px -10px rgba(37, 99, 235, 0.55);
  background: var(--bg);
  color: var(--text);
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
.dark .ca {
  --bg: #070b18;
  --card: #111830;
  --card-2: #1a2342;
  --text: #eef2ff;
  --muted: #94a3c4;
  --line: rgba(255, 255, 255, 0.07);
  --shadow: 0 10px 30px -14px rgba(0, 0, 0, 0.7);
  --glow: 0 14px 34px -10px rgba(99, 102, 241, 0.6);
  --accent: #4f8cff;
  --accent-soft: rgba(79, 140, 255, 0.16);
  --accent-shadow: 0 8px 20px -10px rgba(79, 140, 255, 0.5);
}
.ca-press { transition: transform 160ms cubic-bezier(.2,.8,.2,1), opacity 160ms; }
.ca-press:active { transform: scale(0.97); }
@keyframes ca-up { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
.ca-up { animation: ca-up 520ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes ca-blob { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(14px,-10px) scale(1.08) } }
.ca-blob { animation: ca-blob 9s ease-in-out infinite; }
@keyframes ca-shimmer { 0% { background-position: -300px 0 } 100% { background-position: 300px 0 } }
.ca-skeleton {
  background: linear-gradient(90deg, var(--card-2) 0%, var(--card) 50%, var(--card-2) 100%);
  background-size: 600px 100%;
  animation: ca-shimmer 1.4s linear infinite;
}
@keyframes ca-ring { from { stroke-dashoffset: var(--ca-ring-len) } }
.ca-ring { animation: ca-ring 1.1s cubic-bezier(.2,.8,.2,1) both; }
@keyframes ca-pop { 0% { transform: scale(.5); opacity: 0 } 60% { transform: scale(1.1) } 100% { transform: scale(1); opacity: 1 } }
.ca-pop { animation: ca-pop 560ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes ca-pulse { 0%,100% { box-shadow: 0 0 0 0 rgba(59,130,246,.45) } 50% { box-shadow: 0 0 0 7px rgba(59,130,246,0) } }
.ca-pulse { animation: ca-pulse 2s ease-in-out infinite; }
.ca-scroll::-webkit-scrollbar { display: none; }
.ca-scroll { scrollbar-width: none; }
`;

export function ThemeRoot({ children }: { children: React.ReactNode }) {
  return (
    <div className="ca min-h-dvh">
      <style>{THEME_CSS}</style>
      {children}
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
 * Gradient sarlavha — dekorativ «suv» dog'lari va pastki to'lqin bilan.
 * Ostidagi kartani yuqoriga «suzdirish» uchun pastki joy katta.
 */
export function Hero({
  children,
  className,
  image,
}: {
  children: React.ReactNode;
  className?: string;
  /** Fon rasmi (korxona ishi) — brend rangi ostida ko'rinib turadi. */
  image?: string | null;
}) {
  return (
    <div
      className={cn('relative overflow-hidden px-5 pb-20 pt-6 text-white', className)}
      style={{ background: 'var(--brand)' }}
    >
      {image ? (
        <>
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" aria-hidden />
          <span className="absolute inset-0" style={{ background: 'var(--brand)', opacity: 0.84 }} />
        </>
      ) : null}
      <span className="ca-blob pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/15 blur-2xl" />
      <span
        className="ca-blob pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-cyan-300/30 blur-2xl"
        style={{ animationDelay: '-4s' }}
      />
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
    'rounded-[26px] bg-(--card) p-5 shadow-(--shadow)',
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
  green: { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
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
        borderRadius: Math.round(size * 0.32),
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
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-semibold leading-snug">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block text-[13px] leading-snug text-(--muted)">{subtitle}</span>
        ) : null}
      </span>
      {after ? <span className="shrink-0 text-right">{after}</span> : null}
      {chevron ? <ChevronRight className="size-5 shrink-0 text-(--muted) opacity-60" /> : null}
    </>
  );
  const cls = cn(
    'flex w-full items-center gap-3.5 py-3 text-left',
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
            <stop offset="0%" stopColor={light ? '#ffffff' : '#06b6d4'} />
            <stop offset="100%" stopColor={light ? '#c7d2fe' : '#7c3aed'} />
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
    success: { background: 'rgba(16,185,129,.13)', color: '#10b981' },
    danger: { background: 'rgba(244,63,94,.13)', color: '#f43f5e' },
    warning: { background: 'rgba(245,158,11,.15)', color: '#f59e0b' },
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
        ? { background: '#fff', color: '#1d4ed8', boxShadow: '0 10px 24px -12px rgba(0,0,0,.35)' }
        : { background: 'var(--card-2)', color: 'var(--text)' };
  const cls = cn(
    'ca-press flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] text-[16px] font-bold disabled:opacity-50',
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

/** Pastda suzuvchi asosiy amal — ostidagi kontent so'nib qoladi. */
export function FloatingAction({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-8"
      style={{ background: 'linear-gradient(to top, var(--bg) 55%, transparent)' }}
    >
      <div className="mx-auto max-w-lg">{children}</div>
    </div>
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
    <div
      className="grid gap-1 rounded-[18px] bg-(--card) p-1.5 shadow-(--shadow)"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className="ca-press rounded-[13px] px-2 py-2.5 text-[14px] font-semibold transition-colors"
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
        <Skeleton className="h-36 rounded-[26px]" />
        <Skeleton className="h-24 rounded-[26px]" />
        <Skeleton className="h-44 rounded-[26px]" />
      </div>
    </div>
  );
}

/** Avatar: logo bo'lsa rasm, bo'lmasa bosh harf — oq shisha kvadratda. */
export function Avatar({
  name,
  src,
  size = 48,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="shrink-0 rounded-[18px] object-cover ring-2 ring-white/40"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[18px] bg-white/20 font-extrabold text-white ring-1 ring-white/30 backdrop-blur"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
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
