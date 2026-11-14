import {
  Activity,
  Bot,
  CheckCircle2,
  ExternalLink,
  ListOrdered,
  MessageCircle,
  Radio,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { InfoCallout, SectionHeader, UnsavedChangesBar } from '@/components/common';
import { FormInput, FormTextarea } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Form } from '@/components/ui/form';
import { PasswordInput } from '@/components/ui/password-input';
import type { CompanySettingsFormData } from '@/modules/auth';
import { CustomerBotFeaturesCard } from './CustomerBotFeaturesCard';
import { CustomerBotAiCard } from './CustomerBotAiCard';
import { CustomerBotPortfolioCard } from './CustomerBotPortfolioCard';
import { CustomerBotWelcomeCard } from './CustomerBotWelcomeCard';

const SETUP_STEPS = [
  'settings.company.customerBot.step1',
  'settings.company.customerBot.step2',
  'settings.company.customerBot.step3',
  'settings.company.customerBot.step4',
] as const;

const HEALTH_KEY = {
  ok: 'healthOk',
  mismatch: 'healthMismatch',
  missing_url: 'healthMissing',
  no_public_url: 'healthNoPublic',
  error: 'healthError',
  disabled: 'healthDisabled',
} as const;

export type CustomerBotCompanyInfo = {
  telegramCustomerBotEnabled?: boolean;
  telegramBotTokenConfigured?: boolean;
  telegramBotTokenHint?: string | null;
  telegramWebhookSecretConfigured?: boolean;
  telegramBotDeepLink?: string | null;
  telegramBotHealth?: {
    status:
      | 'disabled'
      | 'ok'
      | 'mismatch'
      | 'missing_url'
      | 'no_public_url'
      | 'error';
    detail: string | null;
    telegramUrl: string | null;
    lastErrorMessage: string | null;
  } | null;
};

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
  companyInfo?: CustomerBotCompanyInfo | null;
  saving: boolean;
  onSubmit: (data: CompanySettingsFormData) => Promise<void>;
};

/**
 * Korxona mijoz Telegram boti.
 * Webhook URL/secret tenantga ko‘rsatilmaydi — tizim o‘zi ulaydi;
 * ekranda faqat holat, xato matni va mijozga ulashiladigan havola.
 */
export function CustomerBotTab({
  form,
  companyInfo,
  saving,
  onSubmit,
}: Props) {
  const { t } = useTranslation();

  const enabled = Boolean(companyInfo?.telegramCustomerBotEnabled);
  const tokenReady = Boolean(companyInfo?.telegramBotTokenConfigured);
  const secretReady = Boolean(companyInfo?.telegramWebhookSecretConfigured);
  const health = companyInfo?.telegramBotHealth ?? null;
  const healthStatus = health?.status ?? 'disabled';
  // Faqat haqiqiy nosozlikda qizil — status `ok` bo‘lsa eski Telegram
  // eslatmasi (502 va h.k.) e’tiborsiz.
  const webhookError =
    healthStatus === 'ok' || healthStatus === 'disabled'
      ? null
      : health?.lastErrorMessage?.trim() || null;
  const deepLink =
    companyInfo?.telegramBotDeepLink?.trim() ||
    health?.telegramUrl?.trim() ||
    null;
  const connectionOk = enabled && healthStatus === 'ok';

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-6"
          id="customer-bot-form"
        >
          {/* Ulanmagan bot: avval ulash (yo'riqnoma, token, holat). Ulangan
              bot: avval mijoz ko'radigan narsa, texnik qism pastda. */}
          {!enabled ? (
            <>
              <Card>
                <SectionHeader
                  icon={ListOrdered}
                  title={t('settings.company.customerBot.guideTitle')}
                  description={t('settings.company.customerBot.guideDescription')}
                />
                <CardContent className="space-y-4">
                  <InfoCallout
                    tone="info"
                    icon={MessageCircle}
                    title={t('settings.company.customerBot.guideBothTitle')}
                  >
                    {t('settings.company.customerBot.guideBothBody')}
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

              <Card>
                <SectionHeader
                  icon={Bot}
                  title={t('settings.company.customerBot.credsTitle')}
                  description={t('settings.company.customerBot.credsDescription')}
                />
                <CardContent className="space-y-4">
                  <FormInput<CompanySettingsFormData>
                    name="telegramBotUsername"
                    label={t('settings.company.customerBot.username')}
                    hint={t('settings.company.customerBot.usernameHint')}
                  />
                  <FormTextarea<CompanySettingsFormData>
                    name="telegramBotDescription"
                    label={t('settings.company.customerBot.botDescription')}
                    hint={t('settings.company.customerBot.botDescriptionHint')}
                    placeholder={t(
                      'settings.company.customerBot.botDescriptionPlaceholder',
                    )}
                    rows={4}
                  />
                  <FormTextarea<CompanySettingsFormData>
                    name="customerBot.descriptionRu"
                    label={t('settings.company.customerBot.botDescriptionRu')}
                    hint={t('settings.company.customerBot.botDescriptionRuHint')}
                    rows={3}
                  />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="customer-bot-token"
                      >
                        {t('settings.company.customerBot.token')}
                      </label>
                      {tokenReady ? (
                        <Badge variant="success">
                          {t('settings.company.customerBot.configured')}
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          {t('settings.company.customerBot.notConfigured')}
                        </Badge>
                      )}
                    </div>
                    <Controller
                      control={form.control}
                      name="telegramBotToken"
                      render={({ field }) => (
                        <PasswordInput
                          id="customer-bot-token"
                          autoComplete="off"
                          placeholder={
                            companyInfo?.telegramBotTokenHint ??
                            t('settings.company.customerBot.tokenPlaceholder')
                          }
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      )}
                    />
                    <p className="text-xs text-muted-foreground">
                      {companyInfo?.telegramBotTokenHint
                        ? t('settings.company.customerBot.tokenHintConfigured', {
                            hint: companyInfo.telegramBotTokenHint,
                          })
                        : t('settings.company.customerBot.tokenHint')}
                    </p>
                  </div>

                  <InfoCallout tone="primary" icon={Bot}>
                    {t('settings.company.customerBot.disableHint')}
                  </InfoCallout>

                </CardContent>
              </Card>

              <Card>
                <SectionHeader
                  icon={Activity}
                  title={t('settings.company.customerBot.healthTitle')}
                  description={t('settings.company.customerBot.healthDescription')}
                />
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {connectionOk ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="size-3.5" />
                        {t('settings.company.customerBot.statusOk')}
                      </Badge>
                    ) : webhookError || healthStatus === 'error' ? (
                      <Badge variant="danger" className="gap-1">
                        <XCircle className="size-3.5" />
                        {t('settings.company.customerBot.statusError')}
                      </Badge>
                    ) : enabled ? (
                      <Badge variant="muted" className="gap-1">
                        <Radio className="size-3.5" />
                        {t('settings.company.customerBot.statusPending')}
                      </Badge>
                    ) : (
                      <Badge variant="muted" className="gap-1">
                        <Radio className="size-3.5" />
                        {t('settings.company.customerBot.statusOff')}
                      </Badge>
                    )}

                    {enabled ? (
                      <Badge variant="success">
                        {t('settings.company.customerBot.statusOn')}
                      </Badge>
                    ) : null}

                    {/* healthOk = «Ulangan» — yuqoridagi statusOk bilan dublikat;
                        faqat nosozlik holatlarida alohida badge kerak. */}
                    {health &&
                    healthStatus !== 'disabled' &&
                    healthStatus !== 'ok' ? (
                      <Badge variant="muted">
                        {t(
                          `settings.company.customerBot.${HEALTH_KEY[healthStatus]}`,
                        )}
                      </Badge>
                    ) : null}
                  </div>

                  <p className="text-sm text-muted-foreground">
                    {enabled
                      ? t('settings.company.customerBot.enabled')
                      : t('settings.company.customerBot.disabledHint')}
                  </p>

                  <dl className="space-y-3 rounded-xl border border-border/60 bg-muted/30 px-4 py-3.5 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">
                        {t('settings.company.customerBot.connectionLabel')}
                      </dt>
                      <dd className="text-right text-xs font-medium">
                        {secretReady ? (
                          <Badge variant="success">
                            {t('settings.company.customerBot.configured')}
                          </Badge>
                        ) : (
                          <Badge variant="muted">
                            {t('settings.company.customerBot.notConfigured')}
                          </Badge>
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">
                        {t('settings.company.customerBot.deepLinkLabel')}
                      </dt>
                      <dd className="max-w-[65%] truncate text-right text-xs font-medium">
                        {deepLink || '—'}
                      </dd>
                    </div>
                    {health?.detail ? (
                      <div className="flex justify-between gap-3">
                        <dt className="shrink-0 text-muted-foreground">
                          {t('settings.company.customerBot.healthDetail')}
                        </dt>
                        <dd className="max-w-[65%] text-right text-xs text-muted-foreground">
                          {health.detail}
                        </dd>
                      </div>
                    ) : null}
                    {webhookError ? (
                      <div className="flex justify-between gap-3">
                        <dt className="shrink-0 text-muted-foreground">
                          {t('settings.company.customerBot.webhookErrors')}
                        </dt>
                        <dd className="max-w-[65%] text-right text-xs font-medium text-destructive">
                          {webhookError}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  {healthStatus === 'no_public_url' ? (
                    <InfoCallout tone="warning" icon={ShieldAlert}>
                      {t('settings.company.customerBot.noPublicUrlHint')}
                    </InfoCallout>
                  ) : null}

                  {webhookError || healthStatus === 'error' ? (
                    <InfoCallout tone="warning" icon={ShieldAlert}>
                      {t('settings.company.customerBot.webhookHelp')}
                    </InfoCallout>
                  ) : null}

                  {deepLink ? (
                    <Button type="button" variant="secondary" asChild>
                      <a href={deepLink} target="_blank" rel="noreferrer">
                        <ExternalLink className="size-4" />
                        {t('settings.company.customerBot.openBot')}
                      </a>
                    </Button>
                  ) : null}

                  <p className="text-xs text-muted-foreground">
                    {t('settings.company.customerBot.healthHint')}
                  </p>
                </CardContent>
              </Card>
            </>
          ) : null}

          <CustomerBotFeaturesCard form={form} />

          <CustomerBotAiCard form={form} />

          <CustomerBotWelcomeCard form={form} />
          {/* O'z API'si bor — forma «Saqlash»iga bog'liq emas. */}
          <CustomerBotPortfolioCard />

          {enabled ? (
            <>
              <Card>
                <SectionHeader
                  icon={Bot}
                  title={t('settings.company.customerBot.credsTitle')}
                  description={t('settings.company.customerBot.credsDescription')}
                />
                <CardContent className="space-y-4">
                  <FormInput<CompanySettingsFormData>
                    name="telegramBotUsername"
                    label={t('settings.company.customerBot.username')}
                    hint={t('settings.company.customerBot.usernameHint')}
                  />
                  <FormTextarea<CompanySettingsFormData>
                    name="telegramBotDescription"
                    label={t('settings.company.customerBot.botDescription')}
                    hint={t('settings.company.customerBot.botDescriptionHint')}
                    placeholder={t(
                      'settings.company.customerBot.botDescriptionPlaceholder',
                    )}
                    rows={4}
                  />
                  <FormTextarea<CompanySettingsFormData>
                    name="customerBot.descriptionRu"
                    label={t('settings.company.customerBot.botDescriptionRu')}
                    hint={t('settings.company.customerBot.botDescriptionRuHint')}
                    rows={3}
                  />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="customer-bot-token"
                      >
                        {t('settings.company.customerBot.token')}
                      </label>
                      {tokenReady ? (
                        <Badge variant="success">
                          {t('settings.company.customerBot.configured')}
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          {t('settings.company.customerBot.notConfigured')}
                        </Badge>
                      )}
                    </div>
                    <Controller
                      control={form.control}
                      name="telegramBotToken"
                      render={({ field }) => (
                        <PasswordInput
                          id="customer-bot-token"
                          autoComplete="off"
                          placeholder={
                            companyInfo?.telegramBotTokenHint ??
                            t('settings.company.customerBot.tokenPlaceholder')
                          }
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      )}
                    />
                    <p className="text-xs text-muted-foreground">
                      {companyInfo?.telegramBotTokenHint
                        ? t('settings.company.customerBot.tokenHintConfigured', {
                            hint: companyInfo.telegramBotTokenHint,
                          })
                        : t('settings.company.customerBot.tokenHint')}
                    </p>
                  </div>

                  <InfoCallout tone="primary" icon={Bot}>
                    {t('settings.company.customerBot.disableHint')}
                  </InfoCallout>

                </CardContent>
              </Card>

              <Card>
                <SectionHeader
                  icon={Activity}
                  title={t('settings.company.customerBot.healthTitle')}
                  description={t('settings.company.customerBot.healthDescription')}
                />
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {connectionOk ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="size-3.5" />
                        {t('settings.company.customerBot.statusOk')}
                      </Badge>
                    ) : webhookError || healthStatus === 'error' ? (
                      <Badge variant="danger" className="gap-1">
                        <XCircle className="size-3.5" />
                        {t('settings.company.customerBot.statusError')}
                      </Badge>
                    ) : enabled ? (
                      <Badge variant="muted" className="gap-1">
                        <Radio className="size-3.5" />
                        {t('settings.company.customerBot.statusPending')}
                      </Badge>
                    ) : (
                      <Badge variant="muted" className="gap-1">
                        <Radio className="size-3.5" />
                        {t('settings.company.customerBot.statusOff')}
                      </Badge>
                    )}

                    {enabled ? (
                      <Badge variant="success">
                        {t('settings.company.customerBot.statusOn')}
                      </Badge>
                    ) : null}

                    {/* healthOk = «Ulangan» — yuqoridagi statusOk bilan dublikat;
                        faqat nosozlik holatlarida alohida badge kerak. */}
                    {health &&
                    healthStatus !== 'disabled' &&
                    healthStatus !== 'ok' ? (
                      <Badge variant="muted">
                        {t(
                          `settings.company.customerBot.${HEALTH_KEY[healthStatus]}`,
                        )}
                      </Badge>
                    ) : null}
                  </div>

                  <p className="text-sm text-muted-foreground">
                    {enabled
                      ? t('settings.company.customerBot.enabled')
                      : t('settings.company.customerBot.disabledHint')}
                  </p>

                  <dl className="space-y-3 rounded-xl border border-border/60 bg-muted/30 px-4 py-3.5 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">
                        {t('settings.company.customerBot.connectionLabel')}
                      </dt>
                      <dd className="text-right text-xs font-medium">
                        {secretReady ? (
                          <Badge variant="success">
                            {t('settings.company.customerBot.configured')}
                          </Badge>
                        ) : (
                          <Badge variant="muted">
                            {t('settings.company.customerBot.notConfigured')}
                          </Badge>
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">
                        {t('settings.company.customerBot.deepLinkLabel')}
                      </dt>
                      <dd className="max-w-[65%] truncate text-right text-xs font-medium">
                        {deepLink || '—'}
                      </dd>
                    </div>
                    {health?.detail ? (
                      <div className="flex justify-between gap-3">
                        <dt className="shrink-0 text-muted-foreground">
                          {t('settings.company.customerBot.healthDetail')}
                        </dt>
                        <dd className="max-w-[65%] text-right text-xs text-muted-foreground">
                          {health.detail}
                        </dd>
                      </div>
                    ) : null}
                    {webhookError ? (
                      <div className="flex justify-between gap-3">
                        <dt className="shrink-0 text-muted-foreground">
                          {t('settings.company.customerBot.webhookErrors')}
                        </dt>
                        <dd className="max-w-[65%] text-right text-xs font-medium text-destructive">
                          {webhookError}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  {healthStatus === 'no_public_url' ? (
                    <InfoCallout tone="warning" icon={ShieldAlert}>
                      {t('settings.company.customerBot.noPublicUrlHint')}
                    </InfoCallout>
                  ) : null}

                  {webhookError || healthStatus === 'error' ? (
                    <InfoCallout tone="warning" icon={ShieldAlert}>
                      {t('settings.company.customerBot.webhookHelp')}
                    </InfoCallout>
                  ) : null}

                  {deepLink ? (
                    <Button type="button" variant="secondary" asChild>
                      <a href={deepLink} target="_blank" rel="noreferrer">
                        <ExternalLink className="size-4" />
                        {t('settings.company.customerBot.openBot')}
                      </a>
                    </Button>
                  ) : null}

                  <p className="text-xs text-muted-foreground">
                    {t('settings.company.customerBot.healthHint')}
                  </p>
                </CardContent>
              </Card>
            </>
          ) : null}

          {/* Sahifa uzun — «Saqlash» panel o'zgarish bo'lsa pastda yopishib
              turadi (boshqa sozlama tablaridagidek). Ilgari yagona tugma
              «Bot ma'lumotlari» kartasi ichida, AI kartasidan ancha pastda edi. */}
          {form.formState.isDirty && (
            <UnsavedChangesBar saving={saving} onCancel={() => form.reset()} />
          )}
        </form>
      </Form>
    </div>
  );
}
