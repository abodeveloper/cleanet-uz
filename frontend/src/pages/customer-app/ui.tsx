import { useEffect, useRef } from 'react';
import { ChevronRight, Loader2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TelegramWebApp } from '@/modules/customer-app';

/**
 * Mini App'ning UI qatlami — Telegram'ning o'z ekranlariga o'xshab.
 *
 * Telegram talabi: Mini App «native» ko'rinsin — ranglar foydalanuvchi
 * mavzusidan (`themeParams`, SDK ularni `--tg-theme-*` CSS o'zgaruvchisi
 * qilib qo'yadi), komponentlar esa Telegram sozlamalari kabi: guruhlangan
 * bo'lim, ikonka plitkali qator, pastdagi tizim tugmasi. Shuning uchun bu
 * yerda xodim interfeysining yashil brend rangi va kartalari ATAYLAB
 * ishlatilmaydi — mijoz Telegram ichida, o'z mavzusida.
 *
 * Telegram tashqarisida (ko'rib tekshirish) — iOS mavzusidagi zaxira ranglar.
 */
const THEME_CSS = `
.tg-app {
  --app-bg: var(--tg-theme-secondary-bg-color, #efeff4);
  --app-section: var(--tg-theme-section-bg-color, var(--tg-theme-bg-color, #ffffff));
  --app-text: var(--tg-theme-text-color, #000000);
  --app-hint: var(--tg-theme-hint-color, #8e8e93);
  --app-subtitle: var(--tg-theme-subtitle-text-color, var(--app-hint));
  --app-header: var(--tg-theme-section-header-text-color, #6d6d72);
  --app-accent: var(--tg-theme-accent-text-color, var(--tg-theme-link-color, #2481cc));
  --app-button: var(--tg-theme-button-color, #2481cc);
  --app-button-text: var(--tg-theme-button-text-color, #ffffff);
  --app-separator: var(--tg-theme-section-separator-color, rgba(60, 60, 67, 0.22));
  --app-destructive: var(--tg-theme-destructive-text-color, #ff3b30);
  --app-bar: var(--tg-theme-bottom-bar-bg-color, var(--app-section));
  background: var(--app-bg);
  color: var(--app-text);
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', Roboto, 'Helvetica Neue', Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
.dark .tg-app {
  --app-bg: var(--tg-theme-secondary-bg-color, #000000);
  --app-section: var(--tg-theme-section-bg-color, var(--tg-theme-bg-color, #1c1c1e));
  --app-text: var(--tg-theme-text-color, #ffffff);
  --app-hint: var(--tg-theme-hint-color, #98989e);
  --app-header: var(--tg-theme-section-header-text-color, #8d8d93);
  --app-accent: var(--tg-theme-accent-text-color, var(--tg-theme-link-color, #3e88f7));
  --app-button: var(--tg-theme-button-color, #3e88f7);
  --app-separator: var(--tg-theme-section-separator-color, rgba(84, 84, 88, 0.6));
  --app-destructive: var(--tg-theme-destructive-text-color, #ff453a);
}
.tg-cell { position: relative; }
.tg-cell:not(:first-child)::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  left: var(--tg-inset, 16px);
  height: 1px;
  transform: scaleY(0.5);
  transform-origin: top;
  background: var(--app-separator);
}
.tg-press { transition: background-color 120ms ease, transform 120ms ease; }
.tg-press:active { background-color: color-mix(in srgb, var(--app-text) 8%, transparent); }
@keyframes tg-skeleton { 0%, 100% { opacity: 0.55 } 50% { opacity: 1 } }
.tg-skeleton { animation: tg-skeleton 1.4s ease-in-out infinite; background: color-mix(in srgb, var(--app-hint) 22%, transparent); }
@keyframes tg-pop { 0% { transform: scale(0.6); opacity: 0 } 60% { transform: scale(1.08) } 100% { transform: scale(1); opacity: 1 } }
.tg-pop { animation: tg-pop 420ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes tg-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.tg-in { animation: tg-in 220ms ease-out both; }
`;

export function ThemeRoot({ children }: { children: React.ReactNode }) {
  return (
    <div className="tg-app min-h-dvh">
      <style>{THEME_CSS}</style>
      {children}
    </div>
  );
}

/**
 * Telegram uslubidagi avatar: logo bo'lsa rasm, bo'lmasa nomdan kelib
 * chiqadigan rangli gradient va bosh harf (Telegram chatlaridagidek).
 */
const AVATAR_GRADIENTS = [
  ['#ff885e', '#ff516a'],
  ['#ffcd6a', '#ffa85c'],
  ['#82b1ff', '#665fff'],
  ['#a0de7e', '#54cb68'],
  ['#53edd6', '#28c9b7'],
  ['#72d5fd', '#2a9ef1'],
  ['#e0a2f3', '#d669ed'],
];

export function Avatar({
  name,
  src,
  size = 80,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const [from, to] =
    AVATAR_GRADIENTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_GRADIENTS.length];
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `linear-gradient(180deg, ${from}, ${to})`,
      }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** iOS sozlamalaridagidek rangli plitka — qatorni ko'z bilan tez ajratish uchun. */
export const TILE = {
  blue: '#007aff',
  green: '#34c759',
  orange: '#ff9500',
  red: '#ff3b30',
  purple: '#af52de',
  teal: '#30b0c7',
  indigo: '#5856d6',
  gray: '#8e8e93',
  yellow: '#ffcc00',
} as const;

export function IconTile({
  icon: Icon,
  color,
  emoji,
  size = 30,
}: {
  icon?: LucideIcon;
  color?: string;
  emoji?: string;
  size?: number;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[8px] text-white"
      style={{
        width: size,
        height: size,
        background: emoji ? 'color-mix(in srgb, var(--app-hint) 16%, transparent)' : color,
        fontSize: size * 0.58,
      }}
    >
      {emoji ? <span aria-hidden>{emoji}</span> : Icon ? <Icon size={size * 0.6} strokeWidth={2.2} /> : null}
    </span>
  );
}

export function Section({
  header,
  footer,
  children,
  className,
}: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('tg-in', className)}>
      {header ? (
        <h2 className="mb-1.5 px-4 text-[13px] uppercase tracking-wide text-(--app-header)">
          {header}
        </h2>
      ) : null}
      <div className="overflow-hidden rounded-xl bg-(--app-section)">{children}</div>
      {footer ? (
        <p className="mt-1.5 px-4 text-[13px] leading-snug text-(--app-hint)">{footer}</p>
      ) : null}
    </section>
  );
}

type CellProps = {
  before?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  after?: React.ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  href?: string;
  tone?: 'default' | 'accent' | 'destructive';
  /** Qator ostidagi qo'shimcha (progress chizig'i va h.k.). */
  below?: React.ReactNode;
  className?: string;
};

export function Cell({
  before,
  title,
  subtitle,
  after,
  chevron,
  onClick,
  href,
  tone = 'default',
  below,
  className,
}: CellProps) {
  const body = (
    <>
      <div className="flex min-h-11 items-center gap-3 py-2.5">
        {before}
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              'text-[17px] leading-snug',
              tone === 'accent' && 'text-(--app-accent)',
              tone === 'destructive' && 'text-(--app-destructive)',
            )}
          >
            {title}
          </div>
          {subtitle ? (
            <div className="mt-0.5 text-[14px] leading-snug text-(--app-subtitle)">
              {subtitle}
            </div>
          ) : null}
        </div>
        {after ? (
          <div className="shrink-0 text-right text-[17px] text-(--app-hint)">{after}</div>
        ) : null}
        {chevron ? (
          <ChevronRight className="size-5 shrink-0 text-(--app-hint) opacity-60" />
        ) : null}
      </div>
      {below ? <div className="pb-3">{below}</div> : null}
    </>
  );
  const cls = cn('tg-cell block w-full px-4 text-left', (onClick || href) && 'tg-press', className);
  const style = { ['--tg-inset' as string]: before ? '58px' : '16px' };
  if (href) {
    return (
      <a href={href} className={cls} style={style}>
        {body}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cls} style={style}>
        {body}
      </button>
    );
  }
  return (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/** Telegram uslubidagi segment (ikki-uch tanlov). */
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
      className="grid rounded-[10px] p-0.5"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        background: 'color-mix(in srgb, var(--app-hint) 18%, transparent)',
      }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-[8px] px-2 py-1.5 text-[14px] font-medium transition-all',
            value === o.value
              ? 'bg-(--app-section) shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
              : 'text-(--app-text) opacity-80',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('tg-skeleton rounded-lg', className)} />;
}

export function ScreenSkeleton() {
  return (
    <div className="space-y-6 px-4 pt-6">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="size-20 rounded-full" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}

/**
 * Pastdagi asosiy tugma. Telegram ichida — TIZIM tugmasi (`MainButton`):
 * u foydalanuvchi mavzusi rangida, klaviatura ustida va xavfsiz hududda
 * o'zi joylashadi. Tashqarida (ko'rib tekshirish) — xuddi shunday chizilgan
 * zaxira tugma. Natija: `true` — tizim tugmasi ishlatilyapti.
 */
export function useMainButton(
  webApp: TelegramWebApp,
  opts: { text: string; visible: boolean; disabled?: boolean; progress?: boolean; onClick: () => void },
): boolean {
  const mb = webApp.MainButton;
  const native = Boolean(mb);
  const cb = useRef(opts.onClick);
  cb.current = opts.onClick;

  useEffect(() => {
    if (!native || !mb) return;
    const handler = () => cb.current();
    mb.onClick(handler);
    return () => {
      mb.offClick(handler);
      mb.hide();
    };
  }, [native, mb]);

  useEffect(() => {
    if (!native || !mb) return;
    mb.setParams({
      text: opts.text,
      is_visible: opts.visible,
      is_active: !opts.disabled,
    });
    if (opts.progress) mb.showProgress(false);
    else mb.hideProgress();
  }, [native, mb, opts.text, opts.visible, opts.disabled, opts.progress]);

  return native;
}

export function FallbackMainButton({
  text,
  disabled,
  progress,
  onClick,
}: {
  text: string;
  disabled?: boolean;
  progress?: boolean;
  onClick: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-(--app-bar) px-4 pb-[max(env(safe-area-inset-bottom),10px)] pt-2.5">
      <button
        type="button"
        disabled={disabled || progress}
        onClick={onClick}
        className="mx-auto flex h-[50px] w-full max-w-lg items-center justify-center gap-2 rounded-xl bg-(--app-button) text-[17px] font-semibold text-(--app-button-text) transition-opacity disabled:opacity-50"
      >
        {progress ? <Loader2 className="size-5 animate-spin" /> : null}
        {text}
      </button>
    </div>
  );
}

/** Asosiy tugma: Telegram'da tizimniki, tashqarida zaxirasi. */
export function MainAction(props: {
  webApp: TelegramWebApp;
  text: string;
  visible?: boolean;
  disabled?: boolean;
  progress?: boolean;
  onClick: () => void;
}) {
  const visible = props.visible ?? true;
  const native = useMainButton(props.webApp, { ...props, visible });
  if (native || !visible) return null;
  return (
    <FallbackMainButton
      text={props.text}
      disabled={props.disabled}
      progress={props.progress}
      onClick={props.onClick}
    />
  );
}
