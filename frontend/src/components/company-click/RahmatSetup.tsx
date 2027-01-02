import type { FormEvent } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { UnsavedChangesBar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useServerDraft } from '@/hooks/useServerDraft';
import { useTranslation } from '@/i18n';
import { RAHMAT_ICON } from '@/lib/online-pay-brands';
import {
  useCheckRahmat,
  useUpdateCompanyRahmatSettings,
  type CompanyRahmatSettings,
} from '@/modules/company-click/rahmat';
import { SetupPage, SetupStep, SetupSwitch } from './OnlinePaySteps';

const APPLY_URL = 'https://open.rhmt.uz/';

/** Rahmat (Multicard)ni ulash: shartnoma → kalitlar → soliq kodlari → yoqish. */
export function RahmatSetup({
  settings,
  clickReady,
}: {
  settings: CompanyRahmatSettings;
  /** Rahmat o'chirilsa mijozlar Click'ga qaytadimi. */
  clickReady: boolean;
}) {
  const { t } = useTranslation();
  const update = useUpdateCompanyRahmatSettings();
  const check = useCheckRahmat();
  const { value: form, patch, reset } = useServerDraft({
    applicationId: settings.applicationId ?? '',
    storeId: settings.storeId ?? '',
    mxik: settings.mxik ?? '',
    packageCode: settings.packageCode ?? '',
    vatPercent: settings.vatPercent,
    secretKey: '',
  });

  const dirty =
    form.applicationId !== (settings.applicationId ?? '') ||
    form.storeId !== (settings.storeId ?? '') ||
    form.mxik !== (settings.mxik ?? '') ||
    form.packageCode !== (settings.packageCode ?? '') ||
    form.vatPercent !== settings.vatPercent ||
    form.secretKey.trim() !== '';
  const hasKeys = Boolean(
    form.applicationId.trim() && form.storeId.trim() && (settings.hasSecretKey || form.secretKey.trim()),
  );
  const hasTax = Boolean(form.mxik.trim() && form.packageCode.trim());

  const payload = () => {
    const { secretKey, ...rest } = form;
    return { ...rest, ...(secretKey.trim() ? { secretKey: secretKey.trim() } : {}) };
  };
  // Yoqishda kalitlarni SERVER tekshiradi: noto'g'ri bo'lsa hech narsa saqlanmaydi,
  // yozilgani esa formada qoladi.
  const save = (enabled?: boolean) =>
    update.mutate({ ...payload(), ...(enabled ? { enabled } : {}) }, { onSuccess: reset });

  const field = (
    key: 'applicationId' | 'storeId' | 'mxik' | 'packageCode',
    props?: { inputMode?: 'numeric'; maxLength?: number },
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`rahmat-${key}`}>{t(`settings.companyRahmat.${key}`)}</Label>
      <Input
        id={`rahmat-${key}`}
        value={form[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
        autoComplete="off"
        {...props}
      />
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
        icon={RAHMAT_ICON}
        title={t(`settings.onlinePay.${settings.configured ? 'settingsTitle' : 'connectTitle'}`, {
          name: 'Rahmat',
        })}
      >
        <SetupStep
          number={1}
          done={hasKeys}
          title={t('settings.onlinePay.stepContract')}
          hint={t(hasKeys ? 'settings.onlinePay.contractDone' : 'settings.companyRahmat.noContract')}
        >
          {!hasKeys ? (
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={APPLY_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                {t('settings.companyRahmat.apply')}
              </a>
            </Button>
          ) : null}
        </SetupStep>

        <SetupStep number={2} done={hasKeys} title={t('settings.companyRahmat.keysTitle')}>
          <div className="grid gap-3 sm:grid-cols-2">
            {field('applicationId')}
            {field('storeId')}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rahmat-secret">{t('settings.companyRahmat.secretKey')}</Label>
              <PasswordInput
                id="rahmat-secret"
                value={form.secretKey}
                onChange={(e) => patch({ secretKey: e.target.value })}
                placeholder={t(
                  `settings.companyRahmat.${settings.hasSecretKey ? 'secretPlaceholderSet' : 'secretPlaceholder'}`,
                )}
                autoComplete="new-password"
              />
            </div>
          </div>
        </SetupStep>

        <SetupStep
          number={3}
          done={hasTax}
          title={t('settings.companyRahmat.taxTitle')}
          hint={t('settings.companyRahmat.taxHint')}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {field('mxik', { inputMode: 'numeric', maxLength: 17 })}
            {field('packageCode', { inputMode: 'numeric', maxLength: 20 })}
            <div className="space-y-1.5">
              <Label htmlFor="rahmat-vat">{t('settings.companyRahmat.vat')}</Label>
              <Select
                value={String(form.vatPercent)}
                onValueChange={(v) => patch({ vatPercent: Number(v) })}
              >
                <SelectTrigger id="rahmat-vat" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">{t('settings.companyRahmat.vatNone')}</SelectItem>
                  <SelectItem value="12">{t('settings.companyRahmat.vat12')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </SetupStep>

        <SetupStep
          number={4}
          done={settings.ready}
          title={t(`settings.onlinePay.${settings.enabled ? 'enabledNow' : 'checkAndEnable'}`)}
          hint={t(
            `settings.onlinePay.${
              settings.ready
                ? 'rahmatOn'
                : settings.enabled
                  ? 'stateUnreachable'
                  : settings.replacesClick
                    ? 'rahmatEnableHintClick'
                    : 'rahmatEnableHint'
            }`,
          )}
        >
          <SetupSwitch
            enabled={settings.enabled}
            complete={hasKeys && hasTax}
            dirty={dirty}
            saving={update.isPending}
            onLabel={t('settings.onlinePay.checkAndEnable')}
            offTitle={t('settings.onlinePay.offTitle', { name: 'Rahmat' })}
            offHint={t(`settings.onlinePay.${clickReady ? 'offToClick' : 'offToManual'}`)}
            onTurnOn={() => save(true)}
            onTurnOff={() => update.mutateAsync({ enabled: false })}
            onSaveDraft={() => save()}
            extra={
              // Tekshiruv SAQLANGAN kalitlar bilan — saqlanmagan o'zgarishda yashirinadi.
              !dirty ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={check.isPending}
                  onClick={() => check.mutate()}
                >
                  {check.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                  {t('settings.companyRahmat.check')}
                </Button>
              ) : null
            }
          />
        </SetupStep>
      </SetupPage>
      {settings.enabled && dirty ? <UnsavedChangesBar saving={update.isPending} onCancel={reset} /> : null}
    </form>
  );
}
