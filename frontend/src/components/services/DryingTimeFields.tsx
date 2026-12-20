import { useFormContext } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import type { ServiceCategoryFormData } from '@/modules/services';

/** Odatda qancha quriydi — soat va daqiqa (kategoriya va «Yo'l» oynasida bir xil). */
export function DryingTimeFields() {
  const { t } = useTranslation();
  const { register } = useFormContext<ServiceCategoryFormData>();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Input
        aria-label={t('servicesPage.category.dryHours')}
        type="number"
        min={0}
        max={72}
        inputMode="numeric"
        placeholder="0"
        className="w-16 text-center sm:w-20"
        {...register('dryHours')}
      />
      <span>{t('servicesPage.category.dryHours')}</span>
      <Input
        aria-label={t('servicesPage.category.dryMinutes')}
        type="number"
        min={0}
        max={59}
        step={5}
        inputMode="numeric"
        placeholder="0"
        className="w-16 text-center sm:ml-2 sm:w-20"
        {...register('dryMinutes')}
      />
      <span>{t('servicesPage.category.dryMinutes')}</span>
    </div>
  );
}
