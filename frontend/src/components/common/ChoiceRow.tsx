import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Bir-birini istisno qiladigan tanlov qatori: belgi, nomi va nima bo'lishi. */
export function ChoiceRow({
  checked,
  title,
  hint,
  onSelect,
  children,
  footer,
}: {
  checked: boolean;
  title: string;
  hint: string;
  onSelect: () => void;
  /** Ixtiyoriy misol (masalan bot javobi) — izoh ostida. */
  children?: ReactNode;
  /** Shu tanlovga tegishli boshqa tugmalar — qatorning ichida, lekin tanlov tugmasidan tashqarida. */
  footer?: ReactNode;
}) {
  const surface = checked ? 'bg-primary/10 ring-1 ring-primary/40' : 'bg-muted/40';
  const row = (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
        !footer && cn(surface, !checked && 'hover:bg-muted/70'),
      )}
    >
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full',
          checked ? 'bg-primary text-primary-foreground' : 'bg-background ring-1 ring-border',
        )}
      >
        {checked && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
        {children}
      </span>
    </button>
  );
  if (!footer) return row;
  return (
    <div className={cn('rounded-xl', surface)}>
      {row}
      <div className="px-3 pb-3">{footer}</div>
    </div>
  );
}
