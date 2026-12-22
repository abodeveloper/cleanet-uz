import { useState } from 'react';
import { CircleAlert, CircleCheck, ClockAlert, Split, UserRoundX, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { AttentionIcon, AttentionRow } from '@/modules/operations';

const ICON: Record<AttentionIcon, LucideIcon> = {
  alert: CircleAlert,
  clock: ClockAlert,
  person: UserRoundX,
  split: Split,
};
const TONE = {
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
} as const;

/** Bir qarashda shuncha; qolgani bosilganda ochiladi — sahifa faqat signaldan iborat bo'lib qolmasin. */
const SHOWN = 5;

/** «E'tibor kerak»: nima bo'ldi, nega va bitta tugma. Sex «Asosiy» va «Umumiy» sahifalarida. */
export function AttentionList({
  rows,
  title,
  none,
  onSolve,
}: {
  rows: AttentionRow[];
  title?: string;
  /** Ro'yxat bo'sh bo'lganda. */
  none?: string;
  onSolve?: (orderId: string) => void;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{title ?? t('linePage.attention')}</h2>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        {rows.length ? (
          <ul className="divide-y divide-divider">
            {shown.map((row) => {
              const Icon = ICON[row.icon];
              return (
                <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap sm:px-5">
                  <div className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:basis-auto sm:gap-4">
                    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', TONE[row.tone])}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{row.title}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{row.detail}</p>
                    </div>
                  </div>
                  {'to' in row.action ? (
                    <Button asChild variant="outline" className="max-sm:w-full">
                      <Link to={row.action.to}>{row.action.label}</Link>
                    </Button>
                  ) : (
                    <SolveButton action={row.action} onSolve={onSolve} />
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="flex items-center gap-2.5 p-4 text-sm text-muted-foreground sm:px-5">
            <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
            {none ?? t('linePage.attentionNone')}
          </p>
        )}
        {rows.length > SHOWN ? (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="w-full border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40"
          >
            {all ? t('linePage.attentionLess') : t('linePage.attentionMore', { count: rows.length - SHOWN })}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function SolveButton({ action, onSolve }: { action: { label: string; solve: string }; onSolve?: (orderId: string) => void }) {
  return (
    <Button type="button" variant="outline" className="max-sm:w-full" onClick={() => onSolve?.(action.solve)}>
      {action.label}
    </Button>
  );
}
