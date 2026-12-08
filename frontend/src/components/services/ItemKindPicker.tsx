import { Controller, useFormContext } from 'react-hook-form';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { ITEM_KIND_OPTIONS } from '@/modules/services';

/** Kategoriya rasmi — mijoz ilovasidagi rasm aynan shu. */
export function ItemKindPicker() {
  const { t } = useTranslation();
  const { control } = useFormContext<{ itemKind?: (typeof ITEM_KIND_OPTIONS)[number] }>();
  return (
    <Controller
      control={control}
      name="itemKind"
      render={({ field }) => (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t('servicesPage.fields.itemKind')}</p>
          <div className="grid w-fit grid-cols-5 gap-2 lg:grid-cols-10">
            {ITEM_KIND_OPTIONS.map((k) => {
              const on = field.value === k;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  aria-label={t(`servicesPage.itemKinds.${k}`)}
                  title={t(`servicesPage.itemKinds.${k}`)}
                  onClick={() => field.onChange(k)}
                  className={cn(
                    'rounded-lg border p-1 transition-colors',
                    on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                  )}
                >
                  <ServiceArt flat name="" kind={k} size={38} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    />
  );
}
