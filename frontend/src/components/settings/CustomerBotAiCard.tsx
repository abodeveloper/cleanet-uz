import { Sparkles } from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { ChoiceRow, InfoCallout, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import type { CompanySettingsFormData } from '@/modules/auth';
import { useAiEnabled } from '@/modules/companies/hooks/useCompanyBranding';

const K = 'settings.company.customerBot.ai';

/**
 * Mijoz botidagi AI javoblari: o'chirgich va narx qoidasi. Formaning
 * maydoni — sahifa saqlashi (`UnsavedChangesBar`) bilan yoziladi.
 * Qoidalar serverda: `modules/customer-bot-ai/customer-bot-ai-rules.ts`.
 */
export function CustomerBotAiCard({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const aiAllowed = useAiEnabled();
  const enabled = form.watch('customerBot.aiEnabled');

  return (
    <Card>
      <SectionHeader icon={Sparkles} title={t(`${K}.title`)} description={t(`${K}.description`)} />
      <CardContent className="space-y-4">
        <Controller
          control={form.control}
          name="customerBot.aiEnabled"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{t(`${K}.enabled`)}</p>
                <p className="text-xs text-muted-foreground">{t(`${K}.enabledHint`)}</p>
              </div>
              <Switch
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                aria-label={t(`${K}.enabled`)}
              />
            </div>
          )}
        />

        {enabled ? (
          <>
            <Controller
              control={form.control}
              name="customerBot.aiPrices"
              render={({ field }) => (
                <div className="space-y-2" role="radiogroup" aria-label={t(`${K}.prices`)}>
                  <p className="text-sm font-medium">{t(`${K}.prices`)}</p>
                  <ChoiceRow
                    checked={field.value === 'estimate'}
                    title={t(`${K}.pricesEstimate`)}
                    hint={t(`${K}.pricesEstimateHint`)}
                    onSelect={() => field.onChange('estimate')}
                  />
                  <ChoiceRow
                    checked={field.value === 'redirect'}
                    title={t(`${K}.pricesRedirect`)}
                    hint={t(`${K}.pricesRedirectHint`)}
                    onSelect={() => field.onChange('redirect')}
                  />
                </div>
              )}
            />
            {aiAllowed ? (
              <InfoCallout tone="info">{t(`${K}.usage`)}</InfoCallout>
            ) : (
              <InfoCallout tone="warning">{t(`${K}.aiOff`)}</InfoCallout>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
