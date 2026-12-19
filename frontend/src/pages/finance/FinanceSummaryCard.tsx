import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { MetricHint } from '@/pages/dashboard/_components/MetricHint';

export type SummaryTone =
  | 'green'
  | 'amber'
  | 'red'
  | 'blue'
  | 'violet'
  | 'teal'
  | 'default';

const toneClasses: Record<SummaryTone, string> = {
  green: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400',
  blue: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-400/12 dark:text-violet-400',
  teal: 'bg-primary/10 text-primary',
  default: 'bg-muted text-muted-foreground',
};

function isEmptyValue(value: string): boolean {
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

function formatMetricValue(value: string): string {
  if (isEmptyValue(value)) return '—';
  return value.replace(/(\d+)\.0(?=%|\s|$)/g, '$1');
}

export function FinanceSummaryCard({
  icon: Icon,
  label,
  value,
  tone = 'default',
  hint,
  footer,
  bare = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone?: SummaryTone;
  hint?: string;
  footer?: ReactNode;
  /**
   * Ramkasiz variant — karta boshqa kartaning ICHIDA turganda (masalan
   * ustida davr tanlagichi bo'lgan umumiy blokda). Karta ichida karta
   * ikki qavat soya va ikki chegara berardi.
   */
  bare?: boolean;
}) {
  const empty = isEmptyValue(value);
  const display = formatMetricValue(value);

  const content = (
    <div className={cn('p-3 sm:p-3.5', bare && 'h-full')}>
        <div className={cn('flex items-center gap-2.5', bare && 'flex-wrap')}>
          <div
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-md',
              toneClasses[tone],
            )}
          >
            <Icon className="size-4" />
          </div>
          {/* Tor katakda matn ikonka OSTIGA tushadi: «2 877 280 s / o'm» bo'linardi. */}
          <div className={cn('min-w-0 flex-1', bare && 'basis-32')}>
            <div className="flex min-w-0 items-center gap-1">
              <span
                className={cn(
                  'min-w-0 text-xs font-medium text-muted-foreground',
                  // Tor katakda («Sentabr 2026: ishlab topildi») kesilgan
                  // yorliq o'qilmasdi — ramkasiz variantda ikki qatorga
                  // chiqadi, odatiy kartada esa avvalgidek bitta qator.
                  bare ? 'line-clamp-2 leading-snug' : 'truncate',
                )}
              >
                {label}
              </span>
              {hint ? (
                <span className="inline-flex shrink-0">
                  <MetricHint text={hint} />
                </span>
              ) : null}
            </div>
            <p
              className={cn(
                'mt-1 break-words leading-snug tabular-nums tracking-tight',
                empty
                  ? 'text-sm font-medium text-muted-foreground'
                  : 'text-base font-semibold sm:text-lg',
              )}
            >
              {display}
            </p>
          </div>
        </div>
        {footer ? <div className="mt-2">{footer}</div> : null}
    </div>
  );

  return bare ? content : <Card>{content}</Card>;
}
