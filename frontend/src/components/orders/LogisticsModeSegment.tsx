import { Truck, User } from 'lucide-react';
import { cn } from '@/lib/utils';

export type LogisticsMode = 'driver' | 'customer';

type LogisticsModeSegmentProps = {
  value: LogisticsMode;
  onChange: (value: LogisticsMode) => void;
  driverLabel: string;
  customerLabel: string;
  /** Ekran o‘quvchilar uchun guruh nomi */
  'aria-label'?: string;
  className?: string;
  disabled?: boolean;
};

/**
 * Olib kelish / yetkazish usuli — faqat 2 variant.
 * Select emas: default «Haydovchi», bir bosishda «Mijoz o‘zi».
 */
export function LogisticsModeSegment({
  value,
  onChange,
  driverLabel,
  customerLabel,
  'aria-label': ariaLabel,
  className,
  disabled,
}: LogisticsModeSegmentProps) {
  const options = [
    { value: 'driver' as const, label: driverLabel, icon: Truck },
    { value: 'customer' as const, label: customerLabel, icon: User },
  ];

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'grid grid-cols-2 gap-1 rounded-xl border border-border/40 bg-muted/40 p-1 dark:border-white/15 dark:bg-muted/30',
        className,
      )}
    >
      {options.map((option) => {
        const Icon = option.icon;
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
            className={cn(
              'flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-all',
              selected
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground dark:hover:bg-white/5',
              disabled && 'pointer-events-none opacity-50',
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 text-center leading-tight">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
