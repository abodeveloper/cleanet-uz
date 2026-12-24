import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Sahifa tepasidagi BITTA karta ustuni: nomi, bitta katta raqam va bitta izoh
 * (rahbar «SMS → Xabarnomalar» da tanlagan ko'rinish, 2026-12-23; «Aksiyalar» ham
 * shu). Karta va ustunlar soni — chaqiruvchida.
 */
export function FactColumn({
  icon: Icon,
  label,
  value,
  hint,
  action,
  danger,
}: {
  icon: LucideIcon;
  label: ReactNode;
  value: string;
  hint: ReactNode;
  action?: ReactNode;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 p-5 sm:px-6">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">{label}</span>
        </span>
        {action}
      </div>
      <p className={cn('text-2xl font-bold tracking-tight tabular-nums', danger && 'text-destructive')}>{value}</p>
      {hint ? <p className="text-sm leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
