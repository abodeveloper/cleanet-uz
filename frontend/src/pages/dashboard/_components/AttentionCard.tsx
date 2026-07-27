import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { MetricTone } from './MetricCard';

const toneClasses: Record<MetricTone, string> = {
  default: 'bg-muted text-muted-foreground',
  green: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400',
  blue: 'bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-400',
  teal: 'bg-teal-100 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400',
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
}

export function AttentionCard({
  icon: Icon,
  label,
  count,
  amount,
  to,
  tone = 'amber',
  emptyLabel,
}: AttentionCardProps) {
  const settled = count === 0;

  return (
    <Link to={to} className="block h-full">
      <Card className="h-full bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-(--shadow-float)">
        <CardContent className="flex items-center gap-3 p-4">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg',
              settled
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                : toneClasses[tone],
            )}
          >
            {settled ? <CheckCircle2 className="size-5" /> : <Icon className="size-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{label}</p>
            {settled ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                {emptyLabel ?? '—'}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                <span className="font-bold text-foreground tabular-nums">{count}</span>
                {amount ? <span className="ml-1.5 tabular-nums">· {amount}</span> : null}
              </p>
            )}
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/50" />
        </CardContent>
      </Card>
    </Link>
  );
}
