import type { FormEvent } from 'react';
import { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Switch } from '@/components/ui/switch';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

const CLICK_DOCS_URL = 'https://docs.click.uz/';
const CLICK_CABINET_URL = 'https://my.click.uz/';

const SETUP_STEPS = [
  'settings.platform.clickStep1',
  'settings.platform.clickStep2',
  'settings.platform.clickStep3',
  'settings.platform.clickStep4',
  'settings.platform.clickStep5',
] as const;

/** Platforma Click — tenant obuna to‘lovi (SHOP API). */
export function PlatformClickTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const [copied, setCopied] = useState(false);

  const { value: form, patch, reset } = useServerDraft({
    enabled: settings?.clickEnabled ?? false,
    merchantId: settings?.clickMerchantId ?? '',
    serviceId: settings?.clickServiceId ?? '',
    merchantUserId: settings?.clickMerchantUserId ?? '',
    secretKey: '',
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      clickEnabled: form.enabled,
      clickMerchantId: form.merchantId.trim(),
      clickServiceId: form.serviceId.trim(),
      clickMerchantUserId: form.merchantUserId.trim(),
      ...(form.secretKey.trim()
        ? { clickSecretKey: form.secretKey.trim() }
        : {}),
    });
    reset();
  };

  const handleClearSecret = async () => {
    await updatePlatform.mutateAsync({ clickSecretKey: '' });
    reset();
  };

  const copyWebhook = async () => {
    const url = settings.clickWebhookUrl;
    if (!url) {
      appToast.error(t('settings.platform.clickWebhookMissing'));
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      appToast.success('settings.platform.clickWebhookCopied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t('settings.platform.clickWebhookCopyFailed'));
    }
  };

  const ready = settings.clickConfigured && settings.clickEnabled;

  return (
    <div className="space-y-6">
      <Card>
        <SectionHeader
          icon={BookOpen}
          title={t('settings.platform.clickGuideTitle')}
          description={t('settings.platform.clickGuideDescription')}
        />
        <CardContent className="space-y-4">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            {SETUP_STEPS.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={CLICK_CABINET_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                {t('settings.platform.clickOpenCabinet')}
              </a>
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={CLICK_DOCS_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                {t('settings.platform.clickOpenDocs')}
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={CreditCard}
          title={t('settings.platform.clickTitle')}
          description={t('settings.platform.clickDescription')}
        />
        <CardContent>
          <form className="space-y-4" onSubmit={handleSave}>
            <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium">
                  {t('settings.platform.clickEnabled')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('settings.platform.clickEnabledHint')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ready ? (
                  <Badge variant="success">
                    {t('settings.platform.clickStatusOn')}
                  </Badge>
                ) : (
                  <Badge variant="muted">
                    {t('settings.platform.clickStatusOff')}
                  </Badge>
                )}
                <Switch
                  checked={form.enabled}
                  onCheckedChange={(v) => patch({ enabled: v })}
                />
              </div>
            </div>

            {settings.usingClickEnvFallback && (
              <InfoCallout tone="info" title={t('settings.platform.envFallback')}>
                {t('settings.platform.clickEnvFallback')}
              </InfoCallout>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="click-merchant">
                  {t('settings.platform.clickMerchantId')}
                </label>
                <Input
                  id="click-merchant"
                  value={form.merchantId}
                  onChange={(e) => patch({ merchantId: e.target.value })}
                  placeholder="12345"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="click-service">
                  {t('settings.platform.clickServiceId')}
                </label>
                <Input
                  id="click-service"
                  value={form.serviceId}
                  onChange={(e) => patch({ serviceId: e.target.value })}
                  placeholder="67890"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="click-user">
                  {t('settings.platform.clickMerchantUserId')}
                </label>
                <Input
                  id="click-user"
                  value={form.merchantUserId}
                  onChange={(e) => patch({ merchantUserId: e.target.value })}
                  placeholder="11111"
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  {t('settings.platform.clickMerchantUserIdHint')}
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium" htmlFor="click-secret">
                    {t('settings.platform.clickSecretKey')}
                  </label>
                  {settings.clickSecretKeyHint ? (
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
                  id="click-secret"
                  autoComplete="off"
                  placeholder={
                    settings.clickSecretKeyHint ??
                    t('settings.platform.clickSecretPlaceholder')
                  }
                  value={form.secretKey}
                  onChange={(e) => patch({ secretKey: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t('settings.platform.clickSecretHint')}
                </p>
                {settings.clickSecretKeyHint && !settings.usingClickEnvFallback && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto px-0 text-destructive"
                    onClick={handleClearSecret}
                  >
                    {t('settings.platform.clickClearSecret')}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">
                {t('settings.platform.clickWebhookTitle')}
              </label>
              <div className="flex flex-wrap gap-2">
                <Input
                  readOnly
                  value={
                    settings.clickWebhookUrl ??
                    t('settings.platform.clickWebhookMissing')
                  }
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={copyWebhook}
                  disabled={!settings.clickWebhookUrl}
                  aria-label={t('common.actions.copy')}
                >
                  {copied ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.clickWebhookHint')}
              </p>
              {!settings.publicApiBaseUrl && (
                <InfoCallout tone="warning" title={t('settings.platform.clickNeedApiUrl')}>
                  {t('settings.platform.clickNeedApiUrlBody')}
                </InfoCallout>
              )}
            </div>

            <Button type="submit" disabled={updatePlatform.isPending}>
              {t('settings.platform.clickSave')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
