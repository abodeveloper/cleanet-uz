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
import { InfoCallout, LoadingState, SectionHeader, UnsavedChangesBar } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Switch } from '@/components/ui/switch';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  useCompanyClickSettings,
  useUpdateCompanyClickSettings,
} from '@/modules/company-click';
import {
  useReconcileClickPayment,
  useUnresolvedClickPayments,
} from '@/modules/payments';
import { formatMoney } from '@/lib/utils';
import { Link } from 'react-router-dom';

const CLICK_DOCS_URL = 'https://docs.click.uz/';
const CLICK_CABINET_URL = 'https://my.click.uz/';

const SETUP_STEPS = [
  'settings.companyClick.step1',
  'settings.companyClick.step2',
  'settings.companyClick.step3',
  'settings.companyClick.step4',
] as const;

/** Korxona mijoz to‘lovlari — Click onlayn (SHOP API). */
export function CompanyClickSettingsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = useCompanyClickSettings();
  const update = useUpdateCompanyClickSettings();
  const unresolved = useUnresolvedClickPayments(Boolean(settings?.ready));
  const reconcile = useReconcileClickPayment();
  const [copied, setCopied] = useState(false);

  const { value: form, patch, reset } = useServerDraft({
    enabled: settings?.enabled ?? false,
    merchantId: settings?.merchantId ?? '',
    serviceId: settings?.serviceId ?? '',
    merchantUserId: settings?.merchantUserId ?? '',
    secretKey: '',
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  // Sozlamalar andozasi: saqlash paneli faqat o'zgarish bo'lsa chiqadi.
  const dirty =
    form.enabled !== settings.enabled ||
    form.merchantId !== (settings.merchantId ?? '') ||
    form.serviceId !== (settings.serviceId ?? '') ||
    form.merchantUserId !== (settings.merchantUserId ?? '') ||
    form.secretKey.trim() !== '';

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await update.mutateAsync({
      enabled: form.enabled,
      merchantId: form.merchantId.trim(),
      serviceId: form.serviceId.trim(),
      merchantUserId: form.merchantUserId.trim(),
      ...(form.secretKey.trim() ? { secretKey: form.secretKey.trim() } : {}),
    });
    reset();
  };

  const handleClearSecret = async () => {
    await update.mutateAsync({ clearSecret: true });
    reset();
  };

  const copyWebhook = async () => {
    const url = settings.webhookUrl;
    if (!url) {
      appToast.error(t('settings.companyClick.webhookMissing'));
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      appToast.success('settings.companyClick.webhookCopied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t('settings.companyClick.webhookCopyFailed'));
    }
  };

  const ready = settings.ready;

  return (
    <div className="space-y-6">
      <Card>
        <SectionHeader
          icon={BookOpen}
          title={t('settings.companyClick.guideTitle')}
          description={t('settings.companyClick.guideDescription')}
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
        </CardContent>
      </Card>

      <InfoCallout tone="info" title={t('settings.companyClick.manualTitle')}>
        {t('settings.companyClick.manualHint')}
      </InfoCallout>

      <Card>
        <SectionHeader
          icon={CreditCard}
          title={t('settings.companyClick.title')}
          description={t('settings.companyClick.description')}
        />
        <CardContent>
          <form className="space-y-4" onSubmit={handleSave}>
            <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium">
                  {t('settings.companyClick.enabled')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('settings.companyClick.enabledHint')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ready ? (
                  <Badge variant="success">
                    {t('settings.companyClick.statusOn')}
                  </Badge>
                ) : (
                  <Badge variant="muted">
                    {t('settings.companyClick.statusOff')}
                  </Badge>
                )}
                <Switch
                  checked={form.enabled}
                  onCheckedChange={(v) => patch({ enabled: v })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {t('settings.companyClick.merchantId')}
                </label>
                <Input
                  value={form.merchantId}
                  onChange={(e) => patch({ merchantId: e.target.value })}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {t('settings.companyClick.serviceId')}
                </label>
                <Input
                  value={form.serviceId}
                  onChange={(e) => patch({ serviceId: e.target.value })}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {t('settings.companyClick.merchantUserId')}
                </label>
                <Input
                  value={form.merchantUserId}
                  onChange={(e) => patch({ merchantUserId: e.target.value })}
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  {t('settings.companyClick.merchantUserIdHint')}
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {t('settings.companyClick.secretKey')}
                </label>
                <PasswordInput
                  value={form.secretKey}
                  onChange={(e) => patch({ secretKey: e.target.value })}
                  placeholder={
                    settings.hasSecretKey
                      ? t('settings.companyClick.secretPlaceholderSet')
                      : t('settings.companyClick.secretPlaceholder')
                  }
                  autoComplete="new-password"
                />
                {settings.hasSecretKey ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto px-0 text-xs text-muted-foreground"
                    onClick={() => void handleClearSecret()}
                  >
                    {t('settings.companyClick.clearSecret')}
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                {t('settings.companyClick.webhookUrl')}
              </label>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={settings.webhookUrl ?? ''}
                  className="font-mono text-xs"
                />
                <Button type="button" variant="outline" size="icon" onClick={copyWebhook}>
                  {copied ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t('settings.companyClick.webhookHint')}
              </p>
            </div>

            {dirty && (
              <UnsavedChangesBar saving={update.isPending} onCancel={reset} />
            )}
          </form>
        </CardContent>
      </Card>

      {ready ? (
        <Card>
          <SectionHeader
            icon={CreditCard}
            title={t('settings.companyClick.unresolvedTitle')}
            description={t('settings.companyClick.unresolvedDescription')}
          />
          <CardContent className="space-y-3">
            {/* Ro'yxat ochilmasa «hammasi joyida» deyilmaydi: pul osilib turgan
                bo'lishi mumkin. */}
            {!unresolved.data && unresolved.isError ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">{t('settings.companyClick.unresolvedLoadError')}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={unresolved.isFetching}
                  onClick={() => void unresolved.refetch()}
                >
                  {t('readiness.retry')}
                </Button>
              </div>
            ) : !unresolved.data ? (
              <LoadingState kind="data" />
            ) : unresolved.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('settings.companyClick.unresolvedEmpty')}
              </p>
            ) : (
              unresolved.data.map((row) => (
              <div
                key={row.paymentId}
                className="flex flex-col gap-2 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium">
                    <Link
                      to={`/orders/${row.orderId}`}
                      className="text-primary hover:underline"
                    >
                      № {row.orderNumber ?? '—'}
                    </Link>
                    {row.customerName ? `, ${row.customerName}` : null}
                  </p>
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {formatMoney(row.amount)}
                    {row.clickTransId
                      ? `, Click #${row.clickTransId}`
                      : null}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={reconcile.isPending}
                    onClick={() =>
                      reconcile.mutate({
                        paymentId: row.paymentId,
                        action: 'auto',
                      })
                    }
                  >
                    {t('settings.companyClick.reconcileAuto')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={reconcile.isPending}
                    onClick={() =>
                      reconcile.mutate({
                        paymentId: row.paymentId,
                        action: 'confirm',
                      })
                    }
                  >
                    {t('settings.companyClick.reconcileConfirm')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={reconcile.isPending}
                    onClick={() =>
                      reconcile.mutate({
                        paymentId: row.paymentId,
                        action: 'reject',
                      })
                    }
                  >
                    {t('settings.companyClick.reconcileReject')}
                  </Button>
                </div>
              </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
