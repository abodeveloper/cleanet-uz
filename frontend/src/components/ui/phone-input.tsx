import * as React from 'react';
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
}

export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ className, value, onChange, onBlur, placeholder = '+998 99 123 45 67', ...props }, ref) => {
    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange(normalizePhone(event.target.value));
    };

    return (
      <Input
        ref={ref}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder={placeholder}
        className={cn(className)}
        value={formatPhoneDisplay(value)}
        onChange={handleChange}
        onBlur={onBlur}
        {...props}
      />
    );
  },
);
PhoneInput.displayName = 'PhoneInput';
