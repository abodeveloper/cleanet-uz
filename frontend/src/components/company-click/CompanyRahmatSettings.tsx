import type { FormEvent } from 'react';
import { ExternalLink, Loader2, TriangleAlert, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { InfoCallout, LoadingState, SectionHeader, UnsavedChangesBar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Switch } from '@/components/ui/switch';
import { useServerDraft } from '@/hooks/useServerDraft';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import {
  useCheckRahmat,
  useCompanyRahmatSettings,
  useRahmatIssues,
  useRahmatIssueAction,
  useUpdateCompanyRahmatSettings,
} from '@/modules/company-click/rahmat';

const APPLY_URL = 'https://open.rhmt.uz/';

/** Mijoz to'lovi uchun Rahmat (Multicard): kalitlar, soliq kodlari, farqlar. */
export function CompanyRahmatSettings() {
  const { t } = useTranslation();
  const { data: settings } = useCompanyRahmatSettings();
  const update = useUpdateCompanyRahmatSettings();
  const check = useCheckRahmat();
  const { value: form, patch, reset } = useServerDraft({
    enabled: settings?.enabled ?? false,
    applicationId: settings?.applicationId ?? '',
    storeId: settings?.storeId ?? '',
    mxik: settings?.mxik ?? '',
    packageCode: settings?.packageCode ?? '',
    vatPercent: settings?.vatPercent ?? 0,
    secretKey: '',
  });

  if (!settings) return <LoadingState kind="data" />;
  if (!settings.available) return null;

  const dirty =
    form.enabled !== settings.enabled ||
    form.applicationId !== (settings.applicationId ?? '') ||
    form.storeId !== (settings.storeId ?? '') ||
    form.mxik !== (settings.mxik ?? '') ||
    form.packageCode !== (settings.packageCode ?? '') ||
    form.vatPercent !== settings.vatPercent ||
    form.secretKey.trim() !== '';

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const { secretKey, ...rest } = form;
    await update.mutateAsync({ ...rest, ...(secretKey.trim() ? { secretKey: secretKey.trim() } : {}) });
    reset();
  };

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
    <div className="mb-6 space-y-6">
      <RahmatIssues />
      <Card>
        <SectionHeader
          icon={Wallet}
          title={t('settings.companyRahmat.title')}
          description={t('settings.companyRahmat.description')}
        />
        <CardContent>
          <form className="space-y-6" onSubmit={(e) => void save(e)}>
            <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium">{t('settings.companyRahmat.enabled')}</p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    settings.replacesClick
                      ? 'settings.companyRahmat.enabledHintClick'
                      : 'settings.companyRahmat.enabledHint',
                  )}
                </p>
              </div>
              <Switch
                aria-label={t('settings.companyRahmat.enabled')}
                checked={form.enabled}
                onCheckedChange={(enabled) => patch({ enabled })}
              />
            </div>

            {!settings.configured ? (
              <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">{t('settings.companyRahmat.noContract')}</p>
                <Button type="button" variant="outline" size="sm" className="shrink-0" asChild>
                  <a href={APPLY_URL} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-3.5" />
                    {t('settings.companyRahmat.apply')}
                  </a>
                </Button>
              </div>
            ) : null}

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">{t('settings.companyRahmat.keysTitle')}</h3>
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
            </section>

            <section className="space-y-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold">{t('settings.companyRahmat.taxTitle')}</h3>
                <p className="text-xs text-muted-foreground">{t('settings.companyRahmat.taxHint')}</p>
              </div>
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
            </section>

            {/* Tekshiruv SAQLANGAN kalitlar bilan — saqlanmagan o'zgarishda yashirinadi. */}
            {settings.configured && !dirty ? (
              <Button
                type="button"
                variant="outline"
                disabled={check.isPending}
                onClick={() => check.mutate()}
              >
                {check.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                {t('settings.companyRahmat.check')}
              </Button>
            ) : null}
            {dirty ? <UnsavedChangesBar saving={update.isPending} onCancel={reset} /> : null}
          </form>
        </CardContent>
      </Card>
      {settings.ready && settings.replacesClick ? (
        <InfoCallout tone="info">{t('settings.companyRahmat.clickHidden')}</InfoCallout>
      ) : null}
    </div>
  );
}

/** Rahmat bilan mos kelmagan to'lovlar — bo'lmasa hech narsa chizilmaydi. */
function RahmatIssues() {
  const { t } = useTranslation();
  const { data } = useRahmatIssues();
  const act = useRahmatIssueAction();
  if (!data?.length) return null;
  return (
    <Card>
      <SectionHeader
        icon={TriangleAlert}
        title={t('settings.companyRahmat.issuesTitle')}
        description={t('settings.companyRahmat.issuesDescription')}
      />
      <CardContent className="space-y-3">
        {data.map((row) => (
          <div
            key={row.paymentId}
            className="flex flex-col gap-3 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-medium">
                <Link to={`/orders/${row.orderId}`} className="text-primary hover:underline">
                  №&nbsp;{row.orderNumber ?? '—'}
                </Link>
                <span className="tabular-nums">{formatMoney(row.amount)}</span>
              </p>
              <p className="text-sm text-muted-foreground">{t(`settings.companyRahmat.${row.issue}`)}</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {row.issue === 'unconfirmed' ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ paymentId: row.paymentId, action: 'confirm' })}
                >
                  {t('settings.companyRahmat.confirm')}
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={act.isPending}
                onClick={() => act.mutate({ paymentId: row.paymentId, action: 'resolve' })}
              >
                {t('settings.companyRahmat.resolve')}
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
