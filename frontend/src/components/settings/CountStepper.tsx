import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * − 4 + — sozlamadagi son; klaviaturadan ham yoziladi. Chala yozuv («1» dan
 * keyin «5») o'sha zahoti chegaraga tortilmaydi: ilgari kamida 2 bo'lgan
 * maydonga «12» yozib bo'lmasdi — «1» darrov 2 ga aylanib, «22» chiqardi.
 */
export function CountStepper({
  value,
  min = 1,
  max,
  step = 1,
  label,
  unit,
  className,
  onChange,
}: {
  value: number;
  min?: number;
  max: number;
  /** Tugma bosilganda qadam; qo'lda istalgan son yoziladi. */
  step?: number;
  label: string;
  unit?: string;
  className?: string;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n) || 0));
  const type = (text: string) => {
    setDraft(text);
    const n = Number(text);
    if (text.trim() && Number.isInteger(n) && n >= min && n <= max) onChange(n);
  };
  const button = (sign: -1 | 1, Icon: typeof Minus, name: string) => (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="size-9"
      aria-label={name}
      disabled={sign < 0 ? value <= min : value >= max}
      onClick={() => {
        setDraft(null);
        onChange(clamp(value + sign * step));
      }}
    >
      <Icon className="size-4" />
    </Button>
  );
  return (
    <div className={cn('flex items-center gap-1', className)}>
      {button(-1, Minus, t('dispatch.settings.less'))}
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        aria-label={unit ? `${label}, ${unit}` : label}
        // Brauzerning o'q tugmalari joy olib, «15» ni kesib qo'yardi; − va + bor.
        className="h-9 w-14 px-1 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        value={draft ?? value}
        onChange={(e) => type(e.target.value)}
        onBlur={() => {
          if (draft?.trim()) onChange(clamp(Number(draft)));
          setDraft(null);
        }}
      />
      {button(1, Plus, t('dispatch.settings.more'))}
      {unit ? <span className="w-14 pl-2 text-sm text-muted-foreground">{unit}</span> : null}
    </div>
  );
}
