import { useState, type FormEvent } from 'react';
import { Check, Copy, DownloadCloud, Loader2, PhoneCall } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  useImportCalls,
  useTelephonySettings,
  useUpdateTelephonySettings,
  type TelephonyProviderKind,
  type TelephonySettingsView,
} from '@/modules/telephony';

/**
 * Provayder tarixidan qo'ng'iroqlarni tortib olish.
 *
 * Webhook «jonli» oqim — server o'chgan yoki sozlama noto'g'ri bo'lgan
 * paytdagi qo'ng'iroqlar bazaga tushmaydi. Server har soatda oxirgi kunlarni
 * o'zi moslashtiradi, bu tugma esa telefoniya endi ulanganda butun oyni bir
 * yo'la tiklash uchun.
 */
function ImportCallsSection() {
  const { t } = useTranslation();
  const importCalls = useImportCalls();

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">
        {t('settings.telephony.importTitle')}
      </h3>
      <p className="text-xs text-muted-foreground">
        {t('settings.telephony.importHint')}
      </p>

      <Button
        type="button"
        variant="outline"
        disabled={importCalls.isPending}
        onClick={() => importCalls.mutate({})}
      >
        {importCalls.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <DownloadCloud className="size-4" />
        )}
        {importCalls.isPending
          ? t('settings.telephony.importing')
          : t('settings.telephony.importAction')}
      </Button>

      {importCalls.data ? (
        <p className="text-xs text-muted-foreground">
          {t('settings.telephony.importResult', {
            fetched: importCalls.data.fetched,
            created: importCalls.data.created,
            updated: importCalls.data.updated,
          })}
        </p>
      ) : null}
    </div>
  );
}

const PROVIDERS: { value: TelephonyProviderKind; label: string }[] = [
  { value: 'zadarma', label: 'Zadarma' },
];

/** Webhook manzilini bir bosishda nusxalash — uni qo'lda ko'chirish xatoga moyil. */
function WebhookUrlField({ url }: { url: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      appToast.success('settings.telephony.urlCopied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t('settings.telephony.urlCopyFailed'));
    }
  };

  return (
    <div className="flex gap-2">
      <Input readOnly value={url} className="font-mono text-xs" />
      <Button type="button" variant="outline" size="icon" onClick={copy}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        <span className="sr-only">{t('common.actions.copy')}</span>
      </Button>
    </div>
  );
}

export function TelephonySettingsTab() {
  const { data: settings, isLoading } = useTelephonySettings(true);

  if (isLoading || !settings) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return <TelephonySettingsForm settings={settings} />;
}

function TelephonySettingsForm({
  settings,
}: {
  settings: TelephonySettingsView;
}) {
  const { t } = useTranslation();
  const updateSettings = useUpdateTelephonySettings();

  // Boshlang'ich qiymatlar to'g'ridan-to'g'ri yuklangan sozlamalardan olinadi —
  // effekt bilan sinxronlash foydalanuvchi kiritganini bosib ketardi.
  const [provider, setProvider] = useState<TelephonyProviderKind>(
    settings.provider ?? 'zadarma',
  );
  const [apiKey, setApiKey] = useState(settings.apiKey ?? '');
  // Secret serverdan hech qachon kelmaydi — maydon doim bo'sh boshlanadi.
  const [apiSecret, setApiSecret] = useState('');
  const [enabled, setEnabled] = useState(settings.enabled);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    updateSettings.mutate(
      {
        provider,
        apiKey: apiKey.trim(),
        // Bo'sh secret yuborilmaydi — server uni «o'zgartirmaslik» deb tushunadi.
        ...(apiSecret.trim() ? { apiSecret: apiSecret.trim() } : {}),
        enabled,
      },
      { onSuccess: () => setApiSecret('') },
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <PhoneCall className="size-4" />
          </span>
          <div>
            <CardTitle>{t('settings.telephony.title')}</CardTitle>
            <CardDescription className="mt-1">
              {t('settings.telephony.description')}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="tel-provider">
              {t('settings.telephony.provider')}
            </label>
            <select
              id="tel-provider"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={provider}
              onChange={(e) =>
                setProvider(e.target.value as TelephonyProviderKind)
              }
            >
              {PROVIDERS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              {t('settings.telephony.providerHint')}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="tel-key">
              {t('settings.telephony.apiKey')}
            </label>
            <Input
              id="tel-key"
              autoComplete="off"
              placeholder={t('settings.telephony.apiKeyPlaceholder')}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium" htmlFor="tel-secret">
                {t('settings.telephony.apiSecret')}
              </label>
              {settings?.hasApiSecret ? (
                <Badge variant="success">
                  {t('settings.telephony.configured')}
                </Badge>
              ) : (
                <Badge variant="muted">
                  {t('settings.telephony.notConfigured')}
                </Badge>
              )}
            </div>
            <PasswordInput
              id="tel-secret"
              autoComplete="off"
              placeholder={t('settings.telephony.apiSecretPlaceholder')}
              value={apiSecret}
              onChange={(e) => setApiSecret(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.telephony.apiSecretHint')}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {t('settings.telephony.enabled')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('settings.telephony.enabledHint')}
              </p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>

          <Button type="submit" disabled={updateSettings.isPending}>
            {updateSettings.isPending
              ? t('common.actions.saving')
              : t('common.actions.save')}
          </Button>
        </form>

        <Separator className="my-6" />

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">
            {t('settings.telephony.webhookTitle')}
          </h3>
          {settings?.webhookUrl ? (
            <>
              <WebhookUrlField url={settings.webhookUrl} />
              <p className="text-xs text-muted-foreground">
                {t('settings.telephony.webhookHint')}
              </p>
            </>
          ) : (
            <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              {t('settings.telephony.webhookNotReady')}
            </p>
          )}
        </div>

        <Separator className="my-6" />

        <ImportCallsSection />

        <Separator className="my-6" />

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">
            {t('settings.telephony.stepsTitle')}
          </h3>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            <li>{t('settings.telephony.step1')}</li>
            <li>{t('settings.telephony.step2')}</li>
            <li>{t('settings.telephony.step3')}</li>
            <li>{t('settings.telephony.step4')}</li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}
