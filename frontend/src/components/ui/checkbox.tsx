import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CheckboxProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Native formlar uchun — checked o‘zgarganda. */
  onChange?: (event: { target: { checked: boolean } }) => void;
}

/**
 * Forma checkbox — Switch va mobil CheckboxRow bilan bir xil brend uslubi.
 * Native OS checkbox emas: primary fon + oq belgi.
 */
export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  (
    {
      className,
      checked = false,
      disabled,
      onCheckedChange,
      onChange,
      onClick,
      ...props
    },
    ref,
  ) => {
    const toggle = () => {
      if (disabled) return;
      const next = !checked;
      onCheckedChange?.(next);
      onChange?.({ target: { checked: next } });
    };

    return (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        className={cn(
          'inline-flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors select-none',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-transparent hover:border-primary/45 dark:border-white/25 dark:bg-transparent',
          className,
        )}
        {...props}
        onMouseDown={(event) => {
          // Label bosilganda matn tanlanib ketmasin.
          event.preventDefault();
          props.onMouseDown?.(event);
        }}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) toggle();
        }}
      >
        <Check
          className={cn(
            'size-3.5 stroke-[3]',
            checked ? 'opacity-100' : 'opacity-0',
          )}
          aria-hidden
        />
      </button>
    );
  },
);
Checkbox.displayName = 'Checkbox';
