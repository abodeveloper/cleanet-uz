import { cn } from '@/lib/utils';

/**
 * Rag'bat davridagi bitta raqam: nom, qiymat, izoh. Joriy davr kartasi va
 * natijalar ro'yxatining ochilgan davri BIR XIL ko'rinishda — ikki joyda
 * ikki xil «statistika satri» bo'lmasin.
 */
export function StatTile({
  label,
  value,
  sub,
  tone = 'default',
  compact = false,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'good' | 'muted';
  /** Ro'yxat ichida — kichikroq. */
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-lg',
        compact
          ? 'bg-card px-3 py-2.5 ring-1 ring-border/50 dark:ring-white/10'
          : 'bg-muted/40 px-3.5 py-3 dark:bg-white/4',
      )}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 font-bold leading-tight tabular-nums',
          compact ? 'text-base' : 'text-lg',
          tone === 'good' && 'text-emerald-700 dark:text-emerald-400',
          tone === 'muted' && 'text-muted-foreground',
        )}
      >
        {value}
      </p>
      {sub ? <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
