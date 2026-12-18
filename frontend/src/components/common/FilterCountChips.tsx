import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Sonli chip filtrlar — masalan muddat bo'yicha (Barchasi / Kechikkan / Bugun / Kelgusi). */
export function FilterCountChips({
  items,
  activeValue,
  onSelect,
}: {
  items: { value: string; label: string; count?: number }[];
  activeValue: string;
  onSelect: (value: string) => void;
}) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto overscroll-x-contain px-1 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      {items.map(({ value, label, count }) => {
        const isActive = activeValue === value;
        return (
          <Button
            key={value || 'all'}
            size="sm"
            variant="outline"
            className={cn(
              'shrink-0 sm:shrink',
              // Tanlangan — qora (segment tab kabi); yashil faqat asosiy amalniki.
              isActive &&
                'border-foreground bg-foreground text-background hover:bg-foreground hover:text-background dark:border-white/40 dark:bg-white/15 dark:text-foreground dark:hover:bg-white/15 dark:hover:text-foreground',
            )}
            onClick={() => onSelect(value)}
          >
            {label}
            {count != null ? (
              <span
                className={cn(
                  'ml-1.5 rounded-full px-1.5 text-xs font-medium tabular-nums',
                  isActive
                    ? 'bg-background/20'
                    : 'bg-muted text-muted-foreground dark:bg-white/10 dark:text-foreground/70',
                )}
              >
                {count}
              </span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}
