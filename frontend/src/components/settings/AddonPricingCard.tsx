import { HandCoins } from 'lucide-react';
import { ChoiceRow, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import type { AddonPricing } from '@/modules/services/utils/addon-pricing';

/**
 * Qo'shimcha ishlar yuvish narxining ichida yoki alohida qator — korxona o'zi
 * tanlaydi (egasi, 2026-12-11). Mockup: `docs/mockups/2026-12-11-qoshimcha-ish-hisobi.png`.
 */
export function AddonPricingCard({ value, onChange }: { value: AddonPricing; onChange: (next: AddonPricing) => void }) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={HandCoins}
        title={t('settings.company.addonPricing.title')}
        description={t('settings.company.addonPricing.description')}
      />
      <CardContent className="space-y-5">
        <div role="radiogroup" className="grid gap-3 md:grid-cols-2">
          {(['included', 'separate'] as const).map((mode) => (
            <ChoiceRow
              key={mode}
              checked={value.mode === mode}
              title={t(`settings.company.addonPricing.${mode}`)}
              hint={t(`settings.company.addonPricing.${mode}Hint`)}
              onSelect={() => onChange({ ...value, mode })}
            />
          ))}
        </div>
        {value.mode === 'separate' ? (
          <div className="space-y-2">
            {(['discount', 'staffPercent'] as const).map((key) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border/50 bg-card px-3 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t(`settings.company.addonPricing.${key}`)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t(`settings.company.addonPricing.${key}Hint`)}
                  </span>
                </span>
                <Switch checked={value[key]} onCheckedChange={(on) => onChange({ ...value, [key]: on })} />
              </label>
            ))}
          </div>
        ) : null}
        <p className="text-sm text-muted-foreground">{t('settings.company.addonPricing.note')}</p>
      </CardContent>
    </Card>
  );
}
