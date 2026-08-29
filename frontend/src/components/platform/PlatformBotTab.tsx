import type { FormEvent } from 'react';
import { Bot } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Separator } from '@/components/ui/separator';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  usePlatformTelegramStatus,
  useSendTelegramTest,
  useSyncTelegramCommands,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

/** Platforma Telegram boti: token/username/webhook + ulanish holati. */
export function PlatformBotTab() {
  const { t } = useTranslation();
  const { data: settings } = usePlatformSettings(true);
  const { data: health } = usePlatformTelegramStatus(true);
  const updatePlatform = useUpdatePlatformSettings();
  const syncCommands = useSyncTelegramCommands();
  const sendTest = useSendTelegramTest();

  // Token va maxfiy kalit serverdan qaytmaydi — ular har doim bo'sh boshlanadi.
  const { value: form, patch, reset } = useServerDraft({
    username: settings?.telegramBotUsername ?? '',
    token: '',
    secret: '',
  });

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      telegramBotUsername: form.username,
      ...(form.token.trim() ? { telegramBotToken: form.token.trim() } : {}),
      ...(form.secret.trim()
        ? { telegramWebhookSecret: form.secret.trim() }
        : {}),
    });
    reset();
  };

  return (
    <Card>
      <SectionHeader
        icon={Bot}
        title={t('settings.platform.title')}
        description={t('settings.platform.description')}
      />
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="tg-username">
              {t('settings.platform.botUsername')}
            </label>
            <Input
              id="tg-username"
              placeholder="SmartWashBot"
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
              {settings?.telegramBotTokenConfigured ? (
                <Badge variant="success">{t('settings.platform.configured')}</Badge>
              ) : (
                <Badge variant="muted">{t('settings.platform.notConfigured')}</Badge>
              )}
            </div>
            <PasswordInput
              id="tg-token"
              autoComplete="off"
              placeholder={
                settings?.telegramBotTokenHint ??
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
              {settings?.telegramWebhookSecretConfigured ? (
                <Badge variant="success">{t('settings.platform.configured')}</Badge>
              ) : (
                <Badge variant="muted">{t('settings.platform.notConfigured')}</Badge>
              )}
            </div>
            <PasswordInput
              id="tg-secret"
              autoComplete="off"
              placeholder={
                settings?.telegramWebhookSecretHint ??
                t('settings.platform.secretPlaceholder')
              }
              value={form.secret}
              onChange={(e) => patch({ secret: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.webhookSecretHint')}
            </p>
          </div>

          {settings?.usingEnvFallback && (
            <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              {t('settings.platform.envFallback')}
            </p>
          )}

          <Button type="submit" disabled={updatePlatform.isPending}>
            {updatePlatform.isPending
              ? t('common.actions.saving')
              : t('common.actions.save')}
          </Button>
        </form>

        <Separator className="my-6" />

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">
            {t('settings.platform.healthTitle')}
          </h3>
          <div className="space-y-2 rounded-lg bg-muted/40 px-4 py-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {t('settings.platform.webhookUrl')}
              </span>
              <span className="max-w-[60%] truncate text-right font-medium">
                {health?.webhook?.url || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {t('settings.platform.webhookErrors')}
              </span>
              <span className="text-right font-medium">
                {health?.webhook?.lastErrorMessage ||
                  t('settings.platform.noErrors')}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {t('settings.platform.botLive')}
              </span>
              <span className="font-medium">
                {health?.bot?.username ? `@${health.bot.username}` : '—'}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncCommands.isPending}
              onClick={() => syncCommands.mutate()}
            >
              {t('settings.platform.syncCommands')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={sendTest.isPending}
              onClick={() => sendTest.mutate()}
            >
              {t('settings.platform.sendTest')}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settings.platform.healthHint')}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
