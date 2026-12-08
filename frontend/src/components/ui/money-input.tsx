import * as React from 'react';
import {
  caretFromNumberInputCharCount,
  countNumberInputCaretChars,
  formatNumberInputDisplay,
  limitMoneyInput,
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
  /** Maydon ichida o'ngda turadigan birlik («so'm/kg»). */
  suffix?: string;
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
      suffix,
      ...props
    },
    ref,
  ) => {
    const [focused, setFocused] = React.useState(false);
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const pendingCaret = React.useRef<number | null>(null);

    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        inputRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    // Fokusda yozish holati saqlanadi; tashqarida "5.00" → "5"
    const displayRaw = focused ? value : normalizeNumberInputValue(value) || value;
    const displayValue = formatNumberInputDisplay(displayRaw);

    React.useLayoutEffect(() => {
      const caret = pendingCaret.current;
      const el = inputRef.current;
      if (caret == null || !el || document.activeElement !== el) return;
      el.setSelectionRange(caret, caret);
      pendingCaret.current = null;
    }, [displayValue]);

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const el = event.target;
      const nextRaw = limitMoneyInput(sanitizeNumberInput(el.value));
      const nextDisplay = formatNumberInputDisplay(nextRaw);
      const significant = countNumberInputCaretChars(
        el.value,
        el.selectionStart ?? el.value.length,
      );
      pendingCaret.current = caretFromNumberInputCharCount(
        nextDisplay,
        significant,
      );

      if (nextRaw !== value) {
        onChange(nextRaw);
      } else {
        // Qiymat o‘zgarmagan (masalan, faqat bo‘shliq o‘chirilgan) — kursorni shu yerda tiklaymiz
        requestAnimationFrame(() => {
          const caret = pendingCaret.current;
          if (caret == null || !inputRef.current) return;
          inputRef.current.setSelectionRange(caret, caret);
          pendingCaret.current = null;
        });
      }
    };

    const handleFocus = (event: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      onFocus?.(event);
    };

    const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      pendingCaret.current = null;
      const normalized = normalizeNumberInputValue(value);
      if (normalized !== value) onChange(normalized);
      onBlur?.(event);
    };

    const input = (
      <Input
        ref={setRefs}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        className={cn(suffix && 'pr-20', className)}
        value={displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        {...props}
      />
    );
    if (!suffix) return input;
    return (
      <div className="relative">
        {input}
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
          {suffix}
        </span>
      </div>
    );
  },
);
MoneyInput.displayName = 'MoneyInput';
