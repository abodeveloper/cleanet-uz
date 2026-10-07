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

/** Har doim turadigan prefiks (bo'shliq bilan — kursor undan keyin). */
const PREFIX = '+998 ';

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
    // «+998» — har doim bor, odam faqat qolgan 9 raqamni yozadi. Maydon
    // bosilganda prefiks o'zi chiqadi va kursor uning orqasida turadi; bo'sh
    // maydonda esa yashirin (namuna ko'rinib tursin). Prefiksni o'chirib
    // bo'lmaydi — aks holda «+99 90…» dan qolgan raqamlar mahalliy raqam
    // deb o'qilardi.
    const [focused, setFocused] = React.useState(false);
    const display = formatPhoneDisplay(value) || (focused ? PREFIX : '');

    React.useLayoutEffect(() => {
      const input = innerRef.current;
      const want = caretDigits.current;
      caretDigits.current = null;
      if (!input || want === null || document.activeElement !== input) return;
      const pos = Math.max(PREFIX.length, caretAfterDigits(display, want));
      input.setSelectionRange(pos, pos);
    }, [display]);

    /** Kursor prefiks ichiga tushmasin (bosish, strelka, Home). */
    const keepAfterPrefix = (input: HTMLInputElement) => {
      if (!input.value.startsWith(PREFIX)) return;
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? 0;
      if (start < PREFIX.length) {
        input.setSelectionRange(PREFIX.length, Math.max(end, PREFIX.length));
      }
    };

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const raw = event.target.value;
      const caret = event.target.selectionStart ?? raw.length;
      // Prefiks bor bo'lsa — faqat undan keyingi qism mahalliy raqam (odam
      // to'liq raqamni qo'ysa ham: «+998 +998901234567»).
      const hasPrefix = raw.startsWith('+998');
      const rest = hasPrefix ? raw.slice(4) : raw;
      let local = rest.replace(/\D/g, '');
      if (hasPrefix && local.startsWith('998') && local.length > 9) local = local.slice(3);
      const next = hasPrefix ? (local ? `+998${local.slice(0, 9)}` : '') : normalizePhone(raw);
      let before = raw.slice(0, caret).replace(/\D/g, '').length;
      // Prefiks avtomatik qo'shiladigan holatda (odam «90…» deb yozsa)
      // formatlangan qiymatda kursordan oldin uch raqam ko'proq bo'ladi.
      const rawDigits = raw.replace(/\D/g, '');
      if (!hasPrefix && rawDigits.length && !rawDigits.startsWith('998')) before += 3;
      caretDigits.current = before;
      onChange(next);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? 0;
      // Prefiksni o'chiradigan bosish — e'tiborsiz.
      if (
        input.value.startsWith(PREFIX) &&
        start === end &&
        ((event.key === 'Backspace' && start <= PREFIX.length) ||
          (event.key === 'Delete' && start < PREFIX.length))
      ) {
        event.preventDefault();
      }
      props.onKeyDown?.(event);
    };

    return (
      <div className="relative">
        <Input
          {...props}
          ref={setRefs}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={placeholder}
          disabled={disabled}
          className={cn(checking && 'pr-10', className)}
          value={display}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
            // Prefiks chizilgach kursor uning orqasiga qo'yiladi.
            const input = e.currentTarget;
            requestAnimationFrame(() => {
              if (document.activeElement === input && input.value === PREFIX) {
                input.setSelectionRange(PREFIX.length, PREFIX.length);
              }
            });
          }}
          onSelect={(e) => keepAfterPrefix(e.currentTarget)}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          aria-busy={checking || undefined}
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
