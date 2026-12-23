import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { HintedLabel } from '@/components/common/HintedLabel';

export type MetricTone =
  | 'default'
  | 'green'
  | 'amber'
  | 'red'
  | 'blue'
  | 'violet'
  | 'teal';

const toneClasses: Record<MetricTone, string> = {
  default: 'bg-muted text-muted-foreground',
  green: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400',
  blue: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-400/12 dark:text-violet-400',
  teal: 'bg-primary/10 text-primary',
};

function isEmptyValue(value: string | number | ReactNode): boolean {
  if (typeof value === 'number') return false;
  if (typeof value !== 'string') return false;
  const v = value.trim();
  return (
    v === '' ||
    v === '—' ||
    v === '-' ||
    v === 'N/A' ||
    v === 'Н/Д' ||
    /ma.?lumot\s*yo.?q/i.test(v)
  );
}

/** 100.0% → 100%, uzun matnni ixchamroq ko'rsatish. */
function formatMetricValue(value: string | number): string {
  if (typeof value === 'number') return String(value);
  if (isEmptyValue(value)) return '—';
  return value.replace(/(\d+)\.0(?=%|\s|$)/g, '$1');
}

/** Raqamli metrika (8, 20%, 7.1) vs matnli qiymat (Gilam yuvish). */
function isTextMetricValue(value: string | number | ReactNode): boolean {
  if (typeof value !== 'string') return false;
  return /[^\d\s.,/%+-]/.test(value.trim());
}

/** 7.10 → 7.1, 10.00 → 10 */
function formatShareCompact(share: string | number): string {
  const n = Number(share);
  if (!Number.isFinite(n)) return String(share);
  return String(Number(n.toFixed(2)));
}

/** Buyumlar soni / ulush — rang va bo‘shliq bilan (masalan 8 / 7.1). */
export function WorkCountShareValue({
  count,
  share,
}: {
  count: string | number;
  share: string | number;
}) {
  // Yolg'iz ishlaganda ulush = son: «6 / 6» nimani anglatishi tushunarsiz edi.
  if (Math.abs(Number(count) - Number(share)) < 0.005) return <span className="tabular-nums">{count}</span>;
  return (
    <span className="inline-flex items-baseline gap-1.5 tabular-nums">
      <span className="text-foreground">{count}</span>
      <span className="text-sm font-medium text-muted-foreground/40">/</span>
      <span className="text-emerald-600 dark:text-emerald-400">
        {formatShareCompact(share)}
      </span>
    </span>
  );
}

export interface MetricCardProps {
  label: string;
  value: string | number | ReactNode;
  icon: LucideIcon;
  tone?: MetricTone;
  /** Kichik qo'shimcha satr — matn yoki custom UI. */
  sub?: ReactNode;
  /** Nom oxiridagi «?» — metrika qanday hisoblanishi. */
  hint?: string;
  /** Berilsa, karta bosiladigan link bo'ladi. */
  to?: string;
  /** Link o‘rniga bosish (drill-down). `to` bilan birga ishlatilmasin. */
  onClick?: () => void;
  className?: string;
}

export function MetricCard({
  label,
  value,
  icon: Icon,
  tone = 'default',
  sub,
  hint,
  to,
  onClick,
  className,
}: MetricCardProps) {
  const isNode = typeof value !== 'string' && typeof value !== 'number';
  const empty = !isNode && isEmptyValue(value);
  const textValue = isTextMetricValue(value);
  const display = isNode || textValue ? value : formatMetricValue(value as string | number);

  const body = (
    <CardContent className="flex h-full flex-col p-3 sm:p-3.5">
      <div className="flex min-h-0 flex-1 items-start justify-between gap-2">
        <div className="@container flex min-h-0 min-w-0 flex-1 flex-col gap-1">
          {/* 1. Label */}
          {/* Telefonda karta yarim enda: nom kesilmay ikki qatorga tushadi,
              ikonka esa shu qatorda kichik — summaga to'liq en qolsin. */}
          {/* Tor (yonma-yon) kartada ikki qatorlik joy doim band: nomi qisqa
              qo'shnisi bilan sonlar bir chiziqda tursin. Keng kartada kerak emas. */}
          <div className="flex min-w-0 items-start gap-1.5 max-sm:@max-[13rem]:min-h-8 sm:min-h-5">
            <p className="min-w-0 break-words text-xs font-medium leading-4 text-muted-foreground max-sm:tracking-tight sm:leading-5">
              <HintedLabel label={label} hint={hint} />
            </p>
            <span
              className={cn(
                'ml-auto flex size-6 shrink-0 items-center justify-center rounded-md sm:hidden',
                toneClasses[tone],
              )}
            >
              <Icon className="size-3.5" />
            </span>
          </div>

          {/* 2. Qiymat — ReactNode (badge va h.k.) kesilmasin */}
          <div
            className={cn(
              'flex items-center',
              isNode ? 'min-h-9 overflow-visible py-0.5' : 'min-h-8',
              empty && 'text-muted-foreground',
            )}
          >
            {empty ? (
              <span className="text-xl font-semibold tabular-nums leading-none">
                —
              </span>
            ) : textValue ? (
              <p className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight text-foreground">
                {/* Pul nomi keyingi qatorga tushsin: NBSP bilan «4 590 000 so'n» kesilardi. */}
                {(display as string).replace(/\u00A0(?=\D+$)/, ' ')}
              </p>
            ) : (
              <div
                className={cn(
                  'min-w-0 w-full',
                  isNode
                    ? 'overflow-visible'
                    : 'truncate text-xl font-semibold tabular-nums leading-none tracking-tight',
                )}
              >
                {display}
              </div>
            )}
          </div>

          {/* 3. Pastki satr — faqat matn bo‘lsa (bo‘sh joy band qilinmaydi) */}
          {sub != null && sub !== '' ? (
            typeof sub === 'string' || typeof sub === 'number' ? (
              <p className="break-words text-[11px] leading-4 text-muted-foreground">
                {sub}
              </p>
            ) : (
              <div className="min-w-0 text-[11px] leading-4 text-muted-foreground [&_*]:text-[11px] [&_*]:leading-4">
                {sub}
              </div>
            )
          ) : null}
        </div>

        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg max-sm:hidden',
            toneClasses[tone],
          )}
        >
          <Icon className="size-4" />
        </div>
      </div>
    </CardContent>
  );

  const interactive = !!(to || onClick);
  const cardClass = cn(
    'h-full bg-card transition-all duration-200',
    interactive &&
      'hover:-translate-y-0.5 hover:shadow-(--shadow-float) cursor-pointer',
    className,
  );

  if (to) {
    return (
      <Link to={to} className="block h-full">
        <Card className={cardClass}>{body}</Card>
      </Link>
    );
  }

  if (onClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        className="block h-full w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
      >
        <Card className={cardClass}>{body}</Card>
      </div>
    );
  }

  return <Card className={cardClass}>{body}</Card>;
}
