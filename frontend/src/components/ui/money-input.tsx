import * as React from 'react';
import {
  formatNumberInputDisplay,
  normalizeNumberInputValue,
  sanitizeNumberInput,
} from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

export interface MoneyInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'type'
  > {
  value: string;
  onChange: (value: string) => void;
}

export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(
  (
    {
      className,
      value,
      onChange,
      onBlur,
      onFocus,
      placeholder,
      ...props
    },
    ref,
  ) => {
    const [focused, setFocused] = React.useState(false);

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange(sanitizeNumberInput(event.target.value));
    };

    const handleFocus = (event: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      onFocus?.(event);
    };

    const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      const normalized = normalizeNumberInputValue(value);
      if (normalized !== value) onChange(normalized);
      onBlur?.(event);
    };

    // Fokusda yozish holati saqlanadi; tashqarida "5.00" → "5"
    const displayRaw = focused ? value : normalizeNumberInputValue(value) || value;

    return (
      <Input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        className={cn(className)}
        value={formatNumberInputDisplay(displayRaw)}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        {...props}
      />
    );
  },
);
MoneyInput.displayName = 'MoneyInput';
