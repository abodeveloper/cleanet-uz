import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Ish kunlari: 1 = dushanba … 7 = yakshanba. */
export function WeekdayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (days: number[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      {DAYS.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b),
              )
            }
            className={cn(
              'h-9 min-w-11 rounded-lg px-2.5 text-sm font-medium transition',
              on
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/70',
            )}
          >
            {t(`attendance.weekdays.${d}`)}
          </button>
        );
      })}
    </div>
  );
}
