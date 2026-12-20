import { Clock, MessageSquareHeart, ShoppingBasket } from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { TimeField } from '@/components/ui/time-field';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import type { CompanySettingsFormData } from '@/modules/auth';
import { cn } from '@/lib/utils';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
};

/**
 * Mijoz botining imkoniyatlari: buyurtma so'rovi, baho va ish vaqti.
 * Platforma boti ham shu sozlamaga qaraydi — shuning uchun karta korxona
 * o'z botini ulamagan bo'lsa ham ko'rinadi.
 */
export function CustomerBotFeaturesCard({ form }: Props) {
  const { t } = useTranslation();
  const hoursEnabled = form.watch('customerBot.hoursEnabled');
  const closeError = form.formState.errors.customerBot?.close?.message;

  return (
    <Card>
      <SectionHeader
        icon={ShoppingBasket}
        title={t('settings.company.customerBot.features.title')}
        description={t('settings.company.customerBot.features.description')}
      />
      <CardContent className="divide-y divide-border/60">
        <ToggleRow
          form={form}
          name="customerBot.ordering"
          icon={ShoppingBasket}
          label={t('settings.company.customerBot.features.ordering')}
          hint={t('settings.company.customerBot.features.orderingHint')}
        />
        <ToggleRow
          form={form}
          name="customerBot.rating"
          icon={MessageSquareHeart}
          label={t('settings.company.customerBot.features.rating')}
          hint={t('settings.company.customerBot.features.ratingHint')}
        />
        <div className="space-y-3 py-3">
          <ToggleRow
            form={form}
            name="customerBot.hoursEnabled"
            icon={Clock}
            label={t('settings.company.customerBot.features.hours')}
            hint={t('settings.company.customerBot.features.hoursHint')}
            bare
          />
          {hoursEnabled ? (
            <div className="space-y-3 pl-9">
              <Controller
                control={form.control}
                name="customerBot.days"
                render={({ field }) => (
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((d) => {
                      const on = field.value.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            field.onChange(
                              on
                                ? field.value.filter((x) => x !== d)
                                : [...field.value, d].sort((a, b) => a - b),
                            )
                          }
                          className={cn(
                            'h-8 min-w-11 rounded-md border px-2 text-xs font-medium transition-colors',
                            on
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-background text-muted-foreground hover:bg-muted',
                          )}
                        >
                          {t(`settings.company.customerBot.features.weekdays.${d}`)}
                        </button>
                      );
                    })}
                  </div>
                )}
              />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Controller
                  control={form.control}
                  name="customerBot.open"
                  render={({ field }) => (
                    <TimeField
                      {...field}
                      className="h-9 w-32"
                      aria-label={t('settings.company.customerBot.features.open')}
                    />
                  )}
                />
                <span className="text-muted-foreground">—</span>
                <Controller
                  control={form.control}
                  name="customerBot.close"
                  render={({ field }) => (
                    <TimeField
                      {...field}
                      className="h-9 w-32"
                      aria-label={t('settings.company.customerBot.features.close')}
                    />
                  )}
                />
              </div>
              {closeError ? (
                <p className="text-xs text-destructive">{closeError}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function ToggleRow({
  form,
  name,
  icon: Icon,
  label,
  hint,
  bare = false,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
  name: 'customerBot.ordering' | 'customerBot.rating' | 'customerBot.hoursEnabled';
  icon: typeof Clock;
  label: string;
  hint: string;
  bare?: boolean;
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <div className={cn('flex items-start gap-3', !bare && 'py-3')}>
          <div className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{label}</p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
          <Switch
            checked={Boolean(field.value)}
            onCheckedChange={field.onChange}
            aria-label={label}
          />
        </div>
      )}
    />
  );
}
