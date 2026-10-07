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
    // Kursor joyini saqlash. Qiymat har o'zgarishda qayta formatlanadi
    // (bo'shliqlar qo'yiladi) va brauzer kursorni OXIRIGA tashlardi: o'rtadagi
    // raqamni o'chirgan odam keyingi bosishda oxirgi raqamni o'chirardi.
    // Endi kursordan oldin nechta raqam turgani eslab qolinadi va formatdan
    // keyin kursor aynan o'sha raqamdan keyin qo'yiladi.
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const caretDigits = React.useRef<number | null>(null);
    const setRefs = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };
    const display = formatPhoneDisplay(value);

    React.useLayoutEffect(() => {
      const input = innerRef.current;
      const want = caretDigits.current;
      caretDigits.current = null;
      if (!input || want === null || document.activeElement !== input) return;
      const pos = caretAfterDigits(display, want);
      input.setSelectionRange(pos, pos);
    }, [display]);

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const raw = event.target.value;
      const caret = event.target.selectionStart ?? raw.length;
      let before = raw.slice(0, caret).replace(/\D/g, '').length;
      // Prefiks («+998») avtomatik qo'shiladigan holatda (odam «90…» deb
      // yozsa) formatlangan qiymatda kursordan oldin uch raqam ko'proq bo'ladi.
      const rawDigits = raw.replace(/\D/g, '');
      if (rawDigits.length && !rawDigits.startsWith('998')) before += 3;
      caretDigits.current = before;
      onChange(normalizePhone(raw));
    };

    return (
      <div className="relative">
        <Input
          ref={setRefs}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={placeholder}
          disabled={disabled}
          className={cn(checking && 'pr-10', className)}
          value={display}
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

/** Formatlangan qiymatda `count` ta raqamdan keyingi pozitsiya. */
export function caretAfterDigits(formatted: string, count: number): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]!)) {
      seen += 1;
      if (seen === count) return i + 1;
    }
  }
  return formatted.length;
}
