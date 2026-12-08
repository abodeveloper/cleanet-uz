import { SegmentedChoice } from '@/components/services/SegmentedChoice';
import { useTranslation } from '@/i18n';

export type Scope = 'workshop' | 'on_site' | 'both';

/** Qayerda yuviladi — uchta javob yonma-yon (shablon va tur oynasida bir xil). */
export function ScopePicker({ value, onChange, className }: { value: Scope; onChange: (v: Scope) => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <SegmentedChoice
      label={t('servicesPage.templates.place')}
      options={(['workshop', 'on_site', 'both'] as const).map((v) => ({ value: v, label: t(`servicesPage.templates.places.${v}`) }))}
      value={value}
      onChange={onChange}
      className={className}
    />
  );
}
