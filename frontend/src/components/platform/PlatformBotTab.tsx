import type { FormEvent } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Globe2,
  Link2,
  ListOrdered,
  Radio,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  usePlatformTelegramStatus,
  useSendTelegramTest,
  useSyncTelegramCommands,
  useSyncTelegramWebhook,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

const SETUP_STEPS = [
  'settings.platform.botStep1',
  'settings.platform.botStep2',
  'settings.platform.botStep3',
  'settings.platform.botStep4',
] as const;

/** Platforma Telegram boti — qadamlar, ulanish, token, holat. */
export function PlatformBotTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const { data: health } = usePlatformTelegramStatus(true);
  const updatePlatform = useUpdatePlatformSettings();
  const syncCommands = useSyncTelegramCommands();
  const syncWebhook = useSyncTelegramWebhook();
  const sendTest = useSendTelegramTest();

  const { value: form, patch, reset } = useServerDraft({
    username: settings?.telegramBotUsername ?? '',
    token: '',
    secret: '',
    publicApiBaseUrl: settings?.publicApiBaseUrl ?? '',
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const hasPublicUrl = Boolean(settings.publicApiBaseUrl?.trim());
  const botReady = settings.telegramBotTokenConfigured;
  const secretReady = settings.telegramWebhookSecretConfigured;
  const webhookLive = Boolean(health?.webhook?.url);
  const webhookError = health?.webhook?.lastErrorMessage?.trim() || null;
  const connectionOk = hasPublicUrl && webhookLive && !webhookError;

  const handleSaveAll = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      telegramBotUsername: form.username,
      publicApiBaseUrl: form.publicApiBaseUrl.trim(),
      ...(form.token.trim() ? { telegramBotToken: form.token.trim() } : {}),
      ...(form.secret.trim()
        ? { telegramWebhookSecret: form.secret.trim() }
        : {}),
    });
    reset();
  };

  return (
    <div className="space-y-6">
      {/* 1. Qisqa yo‘riqnoma */}
      <Card>
        <SectionHeader
          icon={ListOrdered}
          title={t('settings.platform.botGuideTitle')}
          description={t('settings.platform.botGuideDescription')}
        />
        <CardContent className="space-y-4">
          <InfoCallout
            tone="info"
            icon={Bot}
            title={t('settings.platform.botBothTitle')}
          >
            {t('settings.platform.botBothBody')}
          </InfoCallout>

          <ol className="space-y-2.5 rounded-xl border border-border/60 bg-muted/30 px-4 py-3.5 text-sm text-muted-foreground">
            {SETUP_STEPS.map((key, i) => (
              <li key={key} className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                  {i + 1}
                </span>
                <span className="leading-snug pt-0.5">{t(key)}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* 2. Production API manzili */}
      <Card>
        <SectionHeader
          icon={Globe2}
          title={t('settings.platform.botTunnelTitle')}
          description={t('settings.platform.botTunnelDescription')}
        />
        <CardContent>
          <form
            onSubmit={(e) => void handleSaveAll(e)}
            className="space-y-4"
            id="platform-bot-form"
          >
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="public-api-url">
                {t('settings.platform.publicApiBaseUrl')}
              </label>
              <Input
                id="public-api-url"
                type="url"
                autoComplete="off"
                className="font-mono text-sm"
                placeholder={t('settings.platform.publicApiBaseUrlPlaceholder')}
                value={form.publicApiBaseUrl}
                onChange={(e) => patch({ publicApiBaseUrl: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.publicApiBaseUrlHint')}
              </p>
              {settings.usingPublicApiEnvFallback ? (
                <InfoCallout tone="warning" icon={ShieldAlert}>
                  {t('settings.platform.publicApiEnvFallback')}
                </InfoCallout>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={updatePlatform.isPending}>
                {updatePlatform.isPending
                  ? t('common.actions.saving')
                  : t('settings.platform.saveTunnel')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={
                  syncWebhook.isPending ||
                  !form.publicApiBaseUrl.trim() ||
                  !botReady ||
                  !secretReady
                }
                onClick={() => syncWebhook.mutate()}
              >
                <Link2 className="size-4" />
                {syncWebhook.isPending
                  ? t('common.actions.saving')
                  : t('settings.platform.syncWebhook')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.botTunnelActionHint')}
            </p>
          </form>
        </CardContent>
      </Card>

      {/* 3. BotFather ma’lumotlari */}
      <Card>
        <SectionHeader
          icon={Bot}
          title={t('settings.platform.botCredsTitle')}
          description={t('settings.platform.botCredsDescription')}
        />
        <CardContent>
          <form
            onSubmit={(e) => void handleSaveAll(e)}
            className="space-y-4"
          >
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="tg-username">
                {t('settings.platform.botUsername')}
              </label>
              <Input
                id="tg-username"
                placeholder="CleanetBot"
                value={form.username}
                onChange={(e) => patch({ username: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.botUsernameHint')}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium" htmlFor="tg-token">
                  {t('settings.platform.botToken')}
                </label>
                {botReady ? (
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
                id="tg-token"
                autoComplete="off"
                placeholder={
                  settings.telegramBotTokenHint ??
                  t('settings.platform.tokenPlaceholder')
                }
                value={form.token}
                onChange={(e) => patch({ token: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.botTokenHint')}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium" htmlFor="tg-secret">
                  {t('settings.platform.webhookSecret')}
                </label>
                {secretReady ? (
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
                id="tg-secret"
                autoComplete="off"
                placeholder={
                  settings.telegramWebhookSecretHint ??
                  t('settings.platform.secretPlaceholder')
                }
                value={form.secret}
                onChange={(e) => patch({ secret: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.webhookSecretHint')}
              </p>
            </div>

            {settings.usingEnvFallback ? (
              <InfoCallout tone="warning" icon={ShieldAlert}>
                {t('settings.platform.envFallback')}
              </InfoCallout>
            ) : null}

            <Button type="submit" disabled={updatePlatform.isPending}>
              {updatePlatform.isPending
                ? t('common.actions.saving')
                : t('settings.platform.saveBotCreds')}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 4. Holat va tekshiruv */}
      <Card>
        <SectionHeader
          icon={Activity}
          title={t('settings.platform.healthTitle')}
          description={t('settings.platform.healthDescription')}
        />
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {connectionOk ? (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="size-3.5" />
                {t('settings.platform.botStatusOk')}
              </Badge>
            ) : webhookError ? (
              <Badge variant="danger" className="gap-1">
                <XCircle className="size-3.5" />
                {t('settings.platform.botStatusError')}
              </Badge>
            ) : (
              <Badge variant="muted" className="gap-1">
                <Radio className="size-3.5" />
                {t('settings.platform.botStatusPending')}
              </Badge>
            )}
          </div>

          <dl className="space-y-3 rounded-xl border border-border/60 bg-muted/30 px-4 py-3.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t('settings.platform.botLive')}
              </dt>
              <dd className="font-medium">
                {health?.bot?.username
                  ? `@${health.bot.username}`
                  : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">
                {t('settings.platform.webhookUrl')}
              </dt>
              <dd className="max-w-[65%] truncate text-right font-mono text-xs font-medium">
                {health?.webhook?.url || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">
                {t('settings.platform.webhookErrors')}
              </dt>
              <dd
                className={`max-w-[65%] text-right text-xs font-medium ${
                  webhookError ? 'text-destructive' : ''
                }`}
              >
                {webhookError || t('settings.platform.noErrors')}
              </dd>
            </div>
          </dl>

          {webhookError ? (
            <InfoCallout tone="warning" icon={ShieldAlert}>
              {t('settings.platform.botWebhookErrorHint')}
            </InfoCallout>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={syncWebhook.isPending || !hasPublicUrl}
              onClick={() => syncWebhook.mutate()}
            >
              <Link2 className="size-4" />
              {t('settings.platform.syncWebhook')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={syncCommands.isPending || !botReady}
              onClick={() => syncCommands.mutate()}
            >
              {t('settings.platform.syncCommands')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={sendTest.isPending || !botReady}
              onClick={() => sendTest.mutate()}
            >
              <Send className="size-4" />
              {t('settings.platform.sendTest')}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settings.platform.healthHint')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
