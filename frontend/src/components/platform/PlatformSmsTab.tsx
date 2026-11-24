import type { FormEvent } from 'react';
import { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Separator } from '@/components/ui/separator';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  useSendSmsTest,
  useSmsTemplates,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import { useAuthStore } from '@/stores/auth-store';

const DEFAULT_FROM = '4546';
const ESKIZ_CABINET_URL = 'https://my.eskiz.uz/';
const ESKIZ_TEXTS_URL = 'https://my.eskiz.uz/';

/** Backend `PASSWORD_RESET_SMS_TEMPLATE_SAMPLE` bilan bir xil — belgi o‘zgarmasin. */
const OTP_TEMPLATE_SAMPLE =
  'Cleanet: hisobingiz parolini tiklash uchun kod — 0000';

/** Backend `ESKIZ_GATEWAY_TEST_TEXT` — test hisobda faqat shu o‘tadi. */
const GATEWAY_TEST_TEXT = 'Bu Eskiz dan test';

const SETUP_STEPS = [
  'settings.platform.smsStep1',
  'settings.platform.smsStep2',
  'settings.platform.smsStep3',
  'settings.platform.smsStep4',
  'settings.platform.smsStep5',
  'settings.platform.smsStep6',
] as const;

/** Platforma SMS (Eskiz) — xodim parol kodi va Telegramsiz mijozga SMS. */
export function PlatformSmsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const sendSmsTest = useSendSmsTest();
  const authPhone = useAuthStore((s) => s.user?.phone ?? '');
  const [copied, setCopied] = useState<string | null>(null);
  const { data: templates } = useSmsTemplates();
  const [testPhone, setTestPhone] = useState(authPhone);

  const { value: form, patch, reset } = useServerDraft({
    email: settings?.eskizEmail ?? '',
    password: '',
    from: settings?.eskizFrom || DEFAULT_FROM,
    monthlyLimit: String(settings?.smsMonthlyCompanyLimit ?? 300),
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      eskizEmail: form.email.trim(),
      eskizFrom: form.from.trim() || DEFAULT_FROM,
      smsMonthlyCompanyLimit: Math.max(0, Math.floor(Number(form.monthlyLimit) || 0)),
      ...(form.password.trim() ? { eskizPassword: form.password.trim() } : {}),
    });
    reset();
  };

  const handleClearPassword = async () => {
    await updatePlatform.mutateAsync({ eskizPassword: '' });
    reset();
  };

  const copyTemplate = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      appToast.success('settings.platform.smsTemplateCopied');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      appToast.error(t('settings.platform.smsTemplateCopyFailed'));
    }
  };

  const handleSendTest = () => {
    const phone = testPhone.trim() || authPhone;
    if (!phone) {
      appToast.error(t('settings.platform.smsTestPhoneRequired'));
      return;
    }
    sendSmsTest.mutate(phone);
  };

  return (
    <div className="space-y-6">
      <Card>
        <SectionHeader
          icon={BookOpen}
          title={t('settings.platform.smsGuideTitle')}
          description={t('settings.platform.smsGuideDescription')}
        />
        <CardContent className="space-y-4">
          <InfoCallout
            tone="warning"
            icon={ShieldAlert}
            title={t('settings.platform.smsTestAccountTitle')}
          >
            {t('settings.platform.smsTestAccountBody')}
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

          <div className="space-y-2">
            <p className="text-sm font-medium">
              {t('settings.platform.smsTemplatesTitle')}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('settings.platform.smsTemplatesHint')}
            </p>
            <ul className="space-y-2">
              {(templates ?? [{ kind: 'password_reset', text: OTP_TEMPLATE_SAMPLE }]).map(
                (tpl) => (
                  <li
                    key={tpl.text}
                    className="flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/40 px-3.5 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        {t(`settings.platform.smsKind.${tpl.kind}`)}
                      </p>
                      <code className="mt-1 block font-mono text-xs leading-relaxed text-foreground">
                        {tpl.text}
                      </code>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={() => void copyTemplate(tpl.text)}
                    >
                      {copied === tpl.text ? (
                        <Check className="size-4" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                      {copied === tpl.text
                        ? t('settings.platform.smsTemplateCopiedShort')
                        : t('settings.platform.smsTemplateCopy')}
                    </Button>
                  </li>
                ),
              )}
            </ul>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" asChild>
              <a
                href={ESKIZ_CABINET_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-4" />
                {t('settings.platform.smsOpenCabinet')}
              </a>
            </Button>
            <Button type="button" variant="outline" asChild>
              <a
                href={ESKIZ_TEXTS_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-4" />
                {t('settings.platform.smsOpenTexts')}
              </a>
            </Button>
          </div>

          <InfoCallout
            tone="warning"
            icon={KeyRound}
            title={t('settings.platform.smsPasswordTitle')}
          >
            {t('settings.platform.smsPasswordBody')}
          </InfoCallout>

          <InfoCallout
            tone="info"
            icon={ShieldAlert}
            title={t('settings.platform.smsTemplateTitle')}
          >
            {t('settings.platform.smsTemplateBody')}
          </InfoCallout>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={Send}
          title={t('settings.platform.smsSendTestTitle')}
          description={t('settings.platform.smsSendTestHint')}
        />
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-border/60 bg-muted/40 px-3.5 py-3">
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.smsSendTestTextLabel')}
            </p>
            <code className="mt-1 block font-mono text-sm text-foreground">
              {GATEWAY_TEST_TEXT}
            </code>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="eskiz-test-phone">
              {t('settings.platform.smsTestPhone')}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="eskiz-test-phone"
                type="tel"
                autoComplete="tel"
                className="font-mono sm:max-w-xs"
                placeholder={t('settings.platform.smsTestPhonePlaceholder')}
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
              <Button
                type="button"
                disabled={!settings.eskizConfigured || sendSmsTest.isPending}
                onClick={handleSendTest}
              >
                <Send className="size-4" />
                {sendSmsTest.isPending
                  ? t('common.actions.saving')
                  : t('settings.platform.smsSendTest')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.smsSendTestNote')}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={MessageSquare}
          title={t('settings.platform.smsTitle')}
          description={t('settings.platform.smsDescription')}
        />
        <CardContent>
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-muted/40 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {t('settings.platform.smsStatus')}
              </p>
              <p className="text-xs text-muted-foreground">
                {settings.eskizConfigured
                  ? t('settings.platform.smsStatusOn')
                  : t('settings.platform.smsStatusOff')}
              </p>
            </div>
            {settings.eskizConfigured ? (
              <Badge variant="success">
                {t('settings.platform.configured')}
              </Badge>
            ) : (
              <Badge variant="muted">
                {t('settings.platform.notConfigured')}
              </Badge>
            )}
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="eskiz-email">
                {t('settings.platform.eskizEmail')}
              </label>
              <Input
                id="eskiz-email"
                type="email"
                autoComplete="off"
                placeholder={t('settings.platform.eskizEmailPlaceholder')}
                value={form.email}
                onChange={(e) => patch({ email: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.eskizEmailHint')}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium" htmlFor="eskiz-password">
                  {t('settings.platform.eskizPassword')}
                </label>
                {settings.eskizConfigured ? (
                  <Badge variant="success">
                    {t('settings.platform.configured')}
                  </Badge>
                ) : null}
              </div>
              <PasswordInput
                id="eskiz-password"
                autoComplete="off"
                placeholder={
                  settings.eskizPasswordHint ??
                  t('settings.platform.eskizPasswordPlaceholder')
                }
                value={form.password}
                onChange={(e) => patch({ password: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.eskizPasswordHint')}
              </p>
            </div>

            <Separator />

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="eskiz-from">
                {t('settings.platform.eskizFrom')}
              </label>
              <Input
                id="eskiz-from"
                autoComplete="off"
                className="max-w-48 font-mono"
                placeholder={DEFAULT_FROM}
                value={form.from}
                onChange={(e) => patch({ from: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.eskizFromHint')}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="sms-monthly-limit">
                {t('settings.platform.smsMonthlyLimit')}
              </label>
              <Input
                id="sms-monthly-limit"
                type="number"
                min={0}
                inputMode="numeric"
                className="max-w-48 tabular-nums"
                value={form.monthlyLimit}
                onChange={(e) => patch({ monthlyLimit: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.platform.smsMonthlyLimitHint')}
              </p>
            </div>

            {settings.usingEskizEnvFallback && (
              <InfoCallout tone="warning">
                {t('settings.platform.eskizEnvFallback')}
              </InfoCallout>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" disabled={updatePlatform.isPending}>
                {updatePlatform.isPending
                  ? t('common.actions.saving')
                  : t('settings.platform.saveSms')}
              </Button>
              {settings.eskizConfigured && !settings.usingEskizEnvFallback && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={updatePlatform.isPending}
                  onClick={() => void handleClearPassword()}
                >
                  {t('settings.platform.clearEskizPassword')}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
