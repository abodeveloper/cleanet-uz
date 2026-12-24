import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { MetricTone } from './MetricCard';
import { HintedLabel } from '@/components/common/HintedLabel';

const toneClasses: Record<MetricTone, string> = {
  default: 'bg-muted text-muted-foreground',
  green: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400',
  blue: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-400/12 dark:text-violet-400',
  teal: 'bg-primary/10 text-primary',
};

export interface AttentionCardProps {
  icon: LucideIcon;
  label: string;
  count: number;
  /** Ixtiyoriy summa (masalan kutilayotgan naqd). */
  amount?: string;
  to: string;
  tone?: MetricTone;
  /** count === 0 bo'lganda ko'rsatiladigan ijobiy matn. */
  emptyLabel?: string;
  /** Label yonida ⓘ tooltip. */
  hint?: string;
}

export function AttentionCard({
  icon: Icon,
  label,
  count,
  amount,
  to,
  tone = 'amber',
  emptyLabel,
  hint,
}: AttentionCardProps) {
  const settled = count === 0;

  return (
    <Link to={to} className="block h-full">
      <Card className="h-full bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-(--shadow-float)">
        {/* Yonma-yon kartalarda nom bir yoki ikki qator bo'ladi. `items-center`
            har kartani o'zicha o'rtalardi — belgi va qiymat har xil balandlikda
            chiqardi (egasi, 2026-12-24). Nom tepadan, qiymat pastdan turadi. */}
        <CardContent className="flex h-full items-start gap-2.5 p-3 pt-3 sm:p-3.5 sm:pt-3.5">
          <div
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-md',
              settled
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400'
                : toneClasses[tone],
            )}
          >
            {settled ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <Icon className="size-4" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col self-stretch">
            <p className="break-words text-xs font-medium leading-5 text-muted-foreground">
              <HintedLabel label={label} hint={hint} />
            </p>
            {/* «›» qiymat qatorida: alohida ustunda turganda nomdan ham joy olib,
                uni ikki qatorga tushirardi. */}
            <div className="mt-auto flex items-center gap-1 pt-0.5">
              {settled ? (
                <p className="min-w-0 flex-1 break-words text-sm font-medium leading-6 text-emerald-600 dark:text-emerald-400">
                  {emptyLabel ?? '—'}
                </p>
              ) : (
                <p className="min-w-0 flex-1 text-xs leading-6 text-muted-foreground">
                  <span className="text-base font-semibold leading-6 tabular-nums tracking-tight text-foreground">
                    {count}
                  </span>
                  {amount ? (
                    <span className="ml-1.5 tabular-nums">{amount}</span>
                  ) : null}
                </p>
              )}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/40" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
