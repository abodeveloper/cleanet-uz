import { useState, type FormEvent } from 'react';
import { CalendarClock } from 'lucide-react';
import { LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import { useTranslation } from '@/i18n';

/** Sozlama kaliti va uning chegaralari — server bilan bir xil. */
const FIELDS = [
  { key: 'subscriptionTrialDays', min: 0, max: 365 },
  { key: 'subscriptionWarnDays', min: 1, max: 90 },
  { key: 'subscriptionGraceDays', min: 0, max: 90 },
  { key: 'autoArchiveDays', min: 0, max: 3650 },
  { key: 'purgeAfterDays', min: 30, max: 3650 },
  // Platforma jurnali — mijozning audit sozlamasidan ALOHIDA (0 = cheksiz).
  { key: 'platformAuditRetentionDays', min: 0, max: 3650 },
] as const;

type RuleKey = (typeof FIELDS)[number]['key'];

/**
 * «Obuna qoidalari» — muddat, ogohlantirish va tozalash siyosati.
 *
 * Bu qiymatlar butun platformaga taalluqli: korxona darajasidagi
 * `grace_days` ularni faqat o'sha korxona uchun bekor qila oladi.
 */
export function PlatformSubscriptionRulesTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const [draft, setDraft] = useState<Partial<Record<RuleKey, string>>>({});

  const valueOf = (key: RuleKey): string =>
    draft[key] ?? String(settings?.[key] ?? '');

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const payload = Object.fromEntries(
      FIELDS.map(({ key }) => [key, Number(valueOf(key))]),
    );
    await updatePlatform.mutateAsync(payload);
    setDraft({});
  };

  return (
    <Card>
      <SectionHeader
        icon={CalendarClock}
        title={t('settings.platform.subscriptionRulesTitle')}
        description={t('settings.platform.subscriptionRulesDescription')}
      />
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className="space-y-2">
                <label className="text-sm font-medium" htmlFor={field.key}>
                  {t(`settings.platform.rules.${field.key}.label`)}
                </label>
                <Input
                  id={field.key}
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={valueOf(field.key)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  {t(`settings.platform.rules.${field.key}.hint`)}
                </p>
              </div>
            ))}
          </div>

          <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {t('settings.platform.rules.deleteNever')}
          </p>

          <Button type="submit" disabled={updatePlatform.isPending}>
            {updatePlatform.isPending
              ? t('common.actions.saving')
              : t('common.actions.save')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
