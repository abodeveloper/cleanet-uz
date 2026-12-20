import * as React from 'react';
import { Clock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTranslation } from '@/i18n';
import { completeTime, isFullTime, typeTime } from '@/lib/time-input';
import { cn } from '@/lib/utils';

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));

export interface TimeFieldProps {
  /** «HH:mm» yoki bo'sh. */
  value: string;
  onChange: (value: string) => void;
  /** Soat oynasidagi daqiqalar oralig'i; qo'lda istalgan daqiqa yoziladi. */
  minuteStep?: 5 | 15;
  /** Bo'shatib bo'lmaydi: chiqishda oldingi vaqt qaytadi. */
  required?: boolean;
  id?: string;
  name?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  onBlur?: () => void;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: React.AriaAttributes['aria-invalid'];
}

/**
 * 24 soatlik vaqt: raqam yoziladi yoki soat belgisidan tanlanadi.
 * `<input type="time">` emas: uning oynasi telefon tilida va ba'zi qurilmada
 * AM/PM bilan chiqardi. Faqat tanlov ro'yxati ham emas: davomatda 08:47 kabi
 * aniq daqiqa kerak.
 */
export const TimeField = React.forwardRef<HTMLInputElement, TimeFieldProps>(
  function TimeField(
    { value, onChange, minuteStep = 5, required, className, disabled, onBlur, ...props },
    ref,
  ) {
    const { t } = useTranslation();
    const [open, setOpen] = React.useState(false);
    // Chala yozuv («08:4») tashqariga chiqmaydi.
    const [draft, setDraft] = React.useState<string | null>(null);
    const text = draft ?? value;
    const [hour = '', minute = ''] = value ? value.split(':') : [];
    const minutes = Array.from({ length: 60 / minuteStep }, (_, i) => pad(i * minuteStep));

    const type = (next: string) => {
      const typed = typeTime(next, text);
      if (isFullTime(typed) || (!typed && !required)) {
        setDraft(null);
        onChange(typed);
      } else setDraft(typed);
    };
    const commit = () => {
      if (draft === null) return;
      setDraft(null);
      if (draft) onChange(completeTime(draft));
    };
    const pick = (next: string) => {
      setDraft(null);
      onChange(next);
    };

    return (
      <div className={cn('relative h-10 w-full', className)}>
        <Input
          {...props}
          ref={ref}
          inputMode="numeric"
          autoComplete="off"
          placeholder="00:00"
          disabled={disabled}
          value={text}
          onChange={(event) => type(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={() => {
            commit();
            onBlur?.();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit();
          }}
          className="h-full pr-9 tabular-nums aria-invalid:border-destructive"
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label={t('common.dateField.openClock')}
              className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
            >
              <Clock className="size-4" aria-hidden />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            collisionPadding={8}
            // Portal hodisalari React'da ota kartaga ham yetib boradi.
            onClick={(event) => event.stopPropagation()}
            className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto border border-border p-3"
          >
            <TimeGrid
              title={t('common.dateField.hour')}
              options={HOURS}
              value={hour}
              onPick={(h) => pick(`${h}:${minute || '00'}`)}
            />
            <TimeGrid
              className="mt-3"
              title={t('common.dateField.minute')}
              options={minutes}
              value={minute}
              onPick={(m) => {
                pick(`${hour || '00'}:${m}`);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
    );
  },
);

/** Ro'yxat emas, katak: oyna ichida Radix suriladigan ro'yxatni to'sib qo'yadi. */
function TimeGrid({
  title,
  options,
  value,
  onPick,
  className,
}: {
  title: string;
  options: string[];
  value: string;
  onPick: (value: string) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={title} className={className}>
      <p className="mb-1 text-xs text-muted-foreground">{title}</p>
      <div className="grid grid-cols-6 gap-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onPick(option)}
            className={cn(
              'flex h-9 w-10 cursor-pointer items-center justify-center rounded-md text-sm tabular-nums transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              option === value
                ? 'bg-foreground font-semibold text-background'
                : 'hover:bg-foreground/10',
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
