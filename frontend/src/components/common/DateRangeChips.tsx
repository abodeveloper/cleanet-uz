import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import type { DateRangeValue } from './DateRangeFilter';
import { DateRangeActiveBanner } from './DateRangeActiveBanner';

interface DateRangeChipsProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  /** Ko'rsatiladigan tez presetlar (default: bugun, kecha, shu hafta, oxirgi 7 kun) */
  presets?: string[];
}

const DEFAULT_QUICK_PRESETS = ['today', 'yesterday', 'thisWeek', 'last7'];

export function DateRangeChips({
  value,
  onChange,
  presets = DEFAULT_QUICK_PRESETS,
}: DateRangeChipsProps) {
  const { t } = useTranslation();

  const selectPreset = (period: string) =>
    onChange({ period, dateFrom: '', dateTo: '' });

  const clear = () => onChange({ period: '', dateFrom: '', dateTo: '' });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={!value.period ? 'default' : 'outline'}
          onClick={clear}
        >
          {t('common.dateFilter.all')}
        </Button>

        {presets.map((preset) => (
          <Button
            key={preset}
            type="button"
            size="sm"
            variant={value.period === preset ? 'default' : 'outline'}
            onClick={() => selectPreset(preset)}
          >
            {t(`common.dateFilter.${preset}`)}
          </Button>
        ))}
      </div>

      <DateRangeActiveBanner value={value} onClear={clear} />
    </div>
  );
}
