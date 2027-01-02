import { useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { UnsavedChangesBar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { useServerDraft } from '@/hooks/useServerDraft';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { CLICK_ICON } from '@/lib/online-pay-brands';
import { useUpdateCompanyClickSettings, type CompanyClickSettings } from '@/modules/company-click';
import { SetupPage, SetupStep, SetupSwitch } from './OnlinePaySteps';

const CLICK_DOCS_URL = 'https://docs.click.uz/';
const CLICK_CABINET_URL = 'https://my.click.uz/';

/** Click'ni ulash: shartnoma → kalitlar → manzil → yoqish. */
export function ClickSetup({
  settings,
  rahmatReady,
}: {
  settings: CompanyClickSettings;
  /** Mijozlar hozir Rahmat orqali to'layapti — Click zaxirada turadi. */
  rahmatReady: boolean;
}) {
  const { t } = useTranslation();
  const update = useUpdateCompanyClickSettings();
  const [copied, setCopied] = useState(false);
  const { value: form, patch, reset } = useServerDraft({
    merchantId: settings.merchantId ?? '',
    serviceId: settings.serviceId ?? '',
    merchantUserId: settings.merchantUserId ?? '',
    secretKey: '',
  });

  const dirty =
    form.merchantId !== (settings.merchantId ?? '') ||
    form.serviceId !== (settings.serviceId ?? '') ||
    form.merchantUserId !== (settings.merchantUserId ?? '') ||
    form.secretKey.trim() !== '';
  const hasKeys = Boolean(
    form.merchantId.trim() && form.serviceId.trim() && (settings.hasSecretKey || form.secretKey.trim()),
  );

  const save = (enabled?: boolean) =>
    update.mutate(
      {
        merchantId: form.merchantId.trim(),
        serviceId: form.serviceId.trim(),
        merchantUserId: form.merchantUserId.trim(),
        ...(form.secretKey.trim() ? { secretKey: form.secretKey.trim() } : {}),
        ...(enabled ? { enabled } : {}),
      },
      { onSuccess: reset },
    );

  const copyAddress = async () => {
    if (!settings.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(settings.webhookUrl);
      setCopied(true);
      appToast.success('settings.companyClick.webhookCopied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t('settings.companyClick.webhookCopyFailed'));
    }
  };

  const field = (key: 'merchantId' | 'serviceId' | 'merchantUserId', hint?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`click-${key}`}>{t(`settings.companyClick.${key}`)}</Label>
      <Input
        id={`click-${key}`}
        value={form[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
        autoComplete="off"
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (settings.enabled && dirty) save();
      }}
    >
      <SetupPage
        icon={CLICK_ICON}
        title={t(`settings.onlinePay.${settings.configured ? 'settingsTitle' : 'connectTitle'}`, {
          name: 'Click',
        })}
      >
        <SetupStep
          number={1}
          done={hasKeys}
          title={t('settings.onlinePay.stepContract')}
          hint={t(hasKeys ? 'settings.onlinePay.contractDone' : 'settings.companyClick.contractHint')}
        >
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={CLICK_CABINET_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                {t('settings.companyClick.openCabinet')}
              </a>
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={CLICK_DOCS_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                {t('settings.companyClick.openDocs')}
              </a>
            </Button>
          </div>
        </SetupStep>

        <SetupStep number={2} done={hasKeys} title={t('settings.companyClick.keysTitle')}>
          <div className="grid gap-3 sm:grid-cols-2">
            {field('merchantId')}
            {field('serviceId')}
            {field('merchantUserId', t('settings.companyClick.merchantUserIdHint'))}
            <div className="space-y-1.5">
              <Label htmlFor="click-secret">{t('settings.companyClick.secretKey')}</Label>
              <PasswordInput
                id="click-secret"
                value={form.secretKey}
                onChange={(e) => patch({ secretKey: e.target.value })}
                placeholder={t(
                  `settings.companyClick.${settings.hasSecretKey ? 'secretPlaceholderSet' : 'secretPlaceholder'}`,
                )}
                autoComplete="new-password"
              />
              {/* Yoqilgan paytda kalitsiz ishlamaydi — avval o'chiriladi. */}
              {settings.hasSecretKey && !settings.enabled ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-auto px-0 text-xs text-muted-foreground"
                  disabled={update.isPending}
                  onClick={() => update.mutate({ clearSecret: true }, { onSuccess: reset })}
                >
                  {t('settings.companyClick.clearSecret')}
                </Button>
              ) : null}
            </div>
          </div>
        </SetupStep>

        <SetupStep
          number={3}
          done={settings.enabled}
          title={t('settings.companyClick.webhookTitle')}
          hint={t(`settings.companyClick.${settings.webhookUrl ? 'webhookHint' : 'webhookMissing'}`)}
        >
          {settings.webhookUrl ? (
            <div className="flex gap-2">
              <Input
                readOnly
                aria-label={t('settings.companyClick.webhookTitle')}
                value={settings.webhookUrl}
                onFocus={(e) => e.target.select()}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label={t('settings.companyClick.webhookCopy')}
                onClick={() => void copyAddress()}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
          ) : null}
        </SetupStep>

        <SetupStep
          number={4}
          done={settings.ready}
          title={t(`settings.onlinePay.${settings.enabled ? 'enabledNow' : 'enable'}`)}
          hint={t(
            `settings.onlinePay.${
              !settings.enabled ? 'clickEnableHint' : rahmatReady ? 'stateStandby' : 'clickOn'
            }`,
          )}
        >
          <SetupSwitch
            enabled={settings.enabled}
            complete={hasKeys}
            dirty={dirty}
            saving={update.isPending}
            onLabel={t('settings.onlinePay.enable')}
            offTitle={t('settings.onlinePay.offTitle', { name: 'Click' })}
            offHint={t(`settings.onlinePay.${rahmatReady ? 'offNoEffect' : 'offToManual'}`)}
            onTurnOn={() => save(true)}
            onTurnOff={() => update.mutateAsync({ enabled: false })}
            onSaveDraft={() => save()}
          />
        </SetupStep>
      </SetupPage>
      {settings.enabled && dirty ? <UnsavedChangesBar saving={update.isPending} onCancel={reset} /> : null}
    </form>
  );
}
