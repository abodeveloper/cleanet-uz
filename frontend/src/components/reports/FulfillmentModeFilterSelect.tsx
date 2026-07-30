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

/** Hisobotlarda: Barchasi | Sexda | Joyida */
export function FulfillmentModeFilterSelect({
  value,
  onChange,
}: FulfillmentModeFilterSelectProps) {
  const { t } = useTranslation();
  return (
    <Select
      value={value || 'all'}
      onValueChange={(v) =>
        onChange(v === 'all' ? '' : (v as 'workshop' | 'on_site'))
      }
    >
      <SelectTrigger className="w-full sm:w-[180px]">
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
  );
}
