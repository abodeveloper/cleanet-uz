import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Buyurtma formasidagi ikki tanlovdan biri: ikonka, nomi, izohi va belgi.
 * Ko'rinishi egasi yoqtirgan holda qoldirilgan (2026-12-25: «bular chiroyli
 * ko'rsatar edi») — `soft` bajarish usuli, `outline` buyurtma turi.
 */
export function ChoiceCard({
  look,
  icon: Icon,
  title,
  hint,
  selected,
  onSelect,
}: {
  look: 'soft' | 'outline';
  icon: LucideIcon;
  title: string;
  hint: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const soft = look === 'soft';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all',
        soft
          ? selected
            ? 'border-primary bg-card shadow-sm dark:border-primary/60 dark:bg-elevated'
            : 'border-transparent bg-muted/55 hover:bg-muted dark:bg-muted/35 dark:hover:bg-muted/55'
          : selected
            ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20 dark:border-primary/40 dark:bg-primary/10'
            : 'border-border hover:border-muted-foreground/30 hover:bg-muted/40',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center transition-colors',
          soft ? 'rounded-full' : 'rounded-lg',
          soft
            ? selected
              ? 'bg-primary/15 text-primary'
              : 'bg-card text-muted-foreground dark:bg-background'
            : selected
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm font-semibold', !soft && selected ? 'text-primary' : 'text-foreground')}>
          {title}
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span>
      </span>
      {selected ? (
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          aria-hidden
        >
          <Check className="size-3 stroke-[3]" />
        </span>
      ) : null}
    </button>
  );
}
