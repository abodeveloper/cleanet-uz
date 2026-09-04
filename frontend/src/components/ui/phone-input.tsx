import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { formatPhoneDisplay, normalizePhone } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

export interface PhoneInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'type'
  > {
  value: string;
  onChange: (value: string) => void;
  /** Telefon bo‘yicha mijoz qidirilayotganda o‘ngda spinner. */
  checking?: boolean;
}

export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  (
    {
      className,
      value,
      onChange,
      onBlur,
      placeholder = '+998 99 123 45 67',
      checking = false,
      disabled,
      ...props
    },
    ref,
  ) => {
    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange(normalizePhone(event.target.value));
    };

    return (
      <div className="relative">
        <Input
          ref={ref}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={placeholder}
          disabled={disabled}
          className={cn(checking && 'pr-10', className)}
          value={formatPhoneDisplay(value)}
          onChange={handleChange}
          onBlur={onBlur}
          aria-busy={checking || undefined}
          {...props}
        />
        {checking ? (
          <span
            className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3"
            aria-hidden
          >
            <Loader2 className="size-4 animate-spin text-primary" />
          </span>
        ) : null}
      </div>
    );
  },
);
PhoneInput.displayName = 'PhoneInput';
