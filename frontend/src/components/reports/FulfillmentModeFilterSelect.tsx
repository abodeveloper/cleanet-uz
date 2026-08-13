import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/i18n';

export type FulfillmentModeFilter = '' | 'workshop' | 'on_site';

interface FulfillmentModeFilterSelectProps {
  value: FulfillmentModeFilter;
  onChange: (value: FulfillmentModeFilter) => void;
}

/** Hisobotlarda (buyurtma/xizmat/xodim): Barchasi | Sexda | Joyida */
export function FulfillmentModeFilterSelect({
  value,
  onChange,
}: FulfillmentModeFilterSelectProps) {
  const { t } = useTranslation();
  return (
    <div className="flex w-full flex-col gap-1 sm:w-auto">
      <Select
        value={value || 'all'}
        onValueChange={(v) =>
          onChange(v === 'all' ? '' : (v as 'workshop' | 'on_site'))
        }
      >
        <SelectTrigger
          className="h-11 w-full bg-card shadow-sm hover:bg-muted focus:bg-card sm:w-[180px]"
          title={t('reports.fulfillmentFilter.opsHint')}
        >
          <SelectValue placeholder={t('reports.fulfillmentFilter.label')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('reports.fulfillmentFilter.all')}</SelectItem>
          <SelectItem value="workshop">
            {t('fulfillmentMode.workshop')}
          </SelectItem>
          <SelectItem value="on_site">{t('fulfillmentMode.on_site')}</SelectItem>
        </SelectContent>
      </Select>
      {value ? (
        <p className="max-w-[220px] text-[11px] leading-snug text-muted-foreground">
          {t('reports.fulfillmentFilter.opsHintShort')}
        </p>
      ) : null}
    </div>
  );
}
