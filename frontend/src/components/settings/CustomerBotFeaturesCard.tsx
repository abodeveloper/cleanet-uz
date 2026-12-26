import { MessageSquareHeart, ShoppingBasket, type LucideIcon } from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import type { CompanySettingsFormData } from '@/modules/auth';

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
};

/**
 * Mijoz botining imkoniyatlari: buyurtma so'rovi va baho. Ish vaqti va javobdagi ism
 * 2026-12-27 dan «Ish qoidalari → Murojaatlar» da (`LeadRulesCards`).
 * Platforma boti ham shu sozlamaga qaraydi — shuning uchun karta korxona
 * o'z botini ulamagan bo'lsa ham ko'rinadi.
 */
export function CustomerBotFeaturesCard({ form }: Props) {
  const { t } = useTranslation();

  return (
    <Card>
      <SectionHeader
        icon={ShoppingBasket}
        title={t('settings.company.customerBot.features.title')}
        description={t('settings.company.customerBot.features.description')}
      />
      <CardContent className="divide-y divide-border/60 py-3">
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
}: {
  form: UseFormReturn<CompanySettingsFormData>;
  name:
    | 'customerBot.ordering'
    | 'customerBot.rating';
  icon: LucideIcon;
  label: string;
  hint: string;
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <div className="flex items-start gap-3 py-3">
          <div className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{label}</p>
            <p className="text-sm text-muted-foreground">{hint}</p>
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
