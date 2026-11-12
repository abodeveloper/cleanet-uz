import { MapPinned } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { LoadingState, SectionHeader, InfoCallout } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PasswordInput } from '@/components/ui/password-input';
import { Switch } from '@/components/ui/switch';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

/** Manzil qidiruvi: Yandex (asosiy) → Nominatim (zaxira). */
export function PlatformGeoTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();

  const { value: form, patch, reset } = useServerDraft({
    apiKey: '',
    enabled: settings?.yandexGeocoderEnabled ?? true,
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async () => {
    await updatePlatform.mutateAsync({
      yandexGeocoderEnabled: form.enabled,
      ...(form.apiKey.trim()
        ? { yandexGeocoderApiKey: form.apiKey.trim() }
        : {}),
    });
    reset();
  };

  const handleClearKey = async () => {
    await updatePlatform.mutateAsync({ yandexGeocoderApiKey: '' });
    reset();
  };

  const providerLabel =
    settings.geocoderProvider === 'yandex'
      ? t('settings.platform.geoProviderYandex')
      : t('settings.platform.geoProviderNominatim');

  const dirty =
    form.enabled !== settings.yandexGeocoderEnabled ||
    Boolean(form.apiKey.trim());

  return (
    <div className="space-y-6">
      <Card>
        <SectionHeader
          icon={MapPinned}
          title={t('settings.platform.geoTitle')}
          description={t('settings.platform.geoDescription')}
        />
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {t('settings.platform.geoActiveProvider')}
            </span>
            <Badge
              variant={
                settings.geocoderProvider === 'yandex' ? 'success' : 'muted'
              }
            >
              {providerLabel}
            </Badge>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">
                {t('settings.platform.yandexGeocoderEnabled')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.yandexGeocoderEnabledHint')}
              </p>
            </div>
            <Switch
              checked={form.enabled}
              onCheckedChange={(v) => patch({ enabled: v })}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium" htmlFor="yandex-geo-key">
                {t('settings.platform.yandexGeocoderKey')}
              </label>
              {settings.yandexGeocoderApiKeyConfigured ? (
                <Badge variant="success">
                  {t('settings.platform.configured')}
                </Badge>
              ) : (
                <Badge variant="muted">
                  {t('settings.platform.notConfigured')}
                </Badge>
              )}
            </div>
            <PasswordInput
              id="yandex-geo-key"
              autoComplete="off"
              placeholder={
                settings.yandexGeocoderApiKeyHint ??
                t('settings.platform.yandexGeocoderKeyPlaceholder')
              }
              value={form.apiKey}
              onChange={(e) => patch({ apiKey: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.yandexGeocoderKeyHint')}
            </p>
          </div>

          {settings.usingYandexGeocoderEnvFallback && (
            <InfoCallout tone="warning">
              {t('settings.platform.yandexGeocoderEnvFallback')}
            </InfoCallout>
          )}

          {settings.yandexGeocoderApiKeyConfigured &&
            !settings.yandexGeocoderEnabled && (
              <InfoCallout tone="info">
                {t('settings.platform.yandexGeocoderDisabledHint')}
              </InfoCallout>
            )}

          {!settings.yandexGeocoderApiKeyConfigured && (
            <InfoCallout tone="info">
              {t('settings.platform.geoNominatimFallbackHint')}
            </InfoCallout>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={updatePlatform.isPending || !dirty}
              onClick={() => void handleSave()}
            >
              {updatePlatform.isPending
                ? t('common.actions.saving')
                : t('settings.platform.saveGeo')}
            </Button>
            {settings.yandexGeocoderApiKeyConfigured &&
              !settings.usingYandexGeocoderEnvFallback && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={updatePlatform.isPending}
                  onClick={() => void handleClearKey()}
                >
                  {t('settings.platform.clearYandexGeocoderKey')}
                </Button>
              )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
