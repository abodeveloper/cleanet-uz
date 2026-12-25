import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Snowflake } from 'lucide-react';
import { LoadingState, SectionHeader } from '@/components/common';
import { SNOWING_KEY } from '@/components/snow/use-snow';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useServerDraft } from '@/hooks/useServerDraft';
import { useTranslation } from '@/i18n';
import { dictFor } from '@/i18n/resources';
import { usePlatformSettings, useUpdatePlatformSettings } from '@/modules/platform-settings';
import {
  daysInMonth,
  parseMonthDay,
  toMonthDay,
  type SnowMode,
} from '@/modules/platform-settings/snow-mode';

/** Forma sozlama yuklangandan keyin ochiladi; bo'sh qiymat ekranga chiqmaydi. */
const EMPTY: SnowMode = { enabled: false, from: '01-01', to: '01-01' };

/**
 * Bayram qori — hamma korxonaga bitta, faqat super admin boshqaradi (owner,
 * 2026-12-25; korxona sozlamasi varianti rad etilgan). Sana YILSIZ (kun va oy):
 * kalendar yilni ham so'rardi, davr esa har yili takrorlanadi.
 */
export function PlatformSnowTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const update = useUpdatePlatformSettings();
  const { value, patch, reset } = useServerDraft<SnowMode>(settings?.snowMode ?? EMPTY);

  if (isLoading || !settings) return <LoadingState kind="data" />;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await update.mutateAsync({ snowMode: value });
    reset();
    // O'zining ekranida ham natija darhol ko'rinsin.
    void queryClient.invalidateQueries({ queryKey: SNOWING_KEY });
  };

  return (
    <Card>
      <SectionHeader
        icon={Snowflake}
        title={t('settings.platform.snow.title')}
        description={t('settings.platform.snow.description')}
        action={
          <Switch
            checked={value.enabled}
            aria-label={t('settings.platform.snow.title')}
            onCheckedChange={(enabled) => patch({ enabled })}
          />
        }
      />
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          {value.enabled ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <DayMonthField
                label={t('settings.platform.snow.from')}
                value={value.from}
                onChange={(from) => patch({ from })}
              />
              <DayMonthField
                label={t('settings.platform.snow.to')}
                value={value.to}
                onChange={(to) => patch({ to })}
              />
            </div>
          ) : null}
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? t('common.actions.saving') : t('common.actions.save')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function DayMonthField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t, locale } = useTranslation();
  const { month, day } = parseMonthDay(value);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
        <Select value={String(day)} onValueChange={(d) => onChange(toMonthDay(month, Number(d)))}>
          <SelectTrigger aria-label={`${label}: ${t('settings.platform.snow.day')}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: daysInMonth(month) }, (_, i) => (
              <SelectItem key={i} value={String(i + 1)}>
                {i + 1}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={String(month)} onValueChange={(m) => onChange(toMonthDay(Number(m), day))}>
          <SelectTrigger aria-label={`${label}: ${t('settings.platform.snow.month')}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dictFor(locale).date.months.map((name, i) => (
              <SelectItem key={name} value={String(i + 1)}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </fieldset>
  );
}
