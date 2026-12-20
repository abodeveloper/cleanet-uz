import type { FormEvent } from "react";
import { useState } from "react";
import { Activity, Check, Copy, RefreshCw } from "lucide-react";
import { useTranslation } from "@/i18n";
import { appToast } from "@/lib/app-toast";
import { ConfirmDialog, LoadingState, SectionHeader } from "@/components/common";
import { InstagramGlyph } from "@/components/common/social-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useServerDraft } from "@/hooks/useServerDraft";
import { useFormatDate } from "@/i18n";
import {
  useMetaWebhookJournal,
  usePlatformSettings,
  useUpdatePlatformSettings,
} from "@/modules/platform-settings";

/**
 * Platforma Meta ilovasi — Instagram Direct va reklama natijalari.
 * Butun platformaga BITTA (Telegram boti kabi); korxonalar o'z
 * Instagram'ini shu ilova orqali ulaydi.
 */
export function PlatformMetaTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();

  const [confirmRegenerate, setConfirmRegenerate] = useState(false);

  const {
    value: form,
    patch,
    reset,
  } = useServerDraft({
    appId: settings?.metaAppId ?? "",
    loginConfigId: settings?.metaLoginConfigId ?? "",
    appSecret: "",
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      metaAppId: form.appId.trim(),
      metaLoginConfigId: form.loginConfigId.trim(),
      ...(form.appSecret.trim()
        ? { metaAppSecret: form.appSecret.trim() }
        : {}),
    });
    reset();
  };

  const handleClearSecret = async () => {
    await updatePlatform.mutateAsync({ metaAppSecret: "" });
    reset();
  };

  const handleRegenerate = async () => {
    await updatePlatform.mutateAsync({ metaRegenerateVerifyToken: true });
    setConfirmRegenerate(false);
  };

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={confirmRegenerate}
        onOpenChange={setConfirmRegenerate}
        title={t("settings.platform.metaRegenerateTitle")}
        description={t("settings.platform.metaRegenerateConfirm")}
        confirmLabel={t("settings.platform.metaRegenerateAction")}
        isLoading={updatePlatform.isPending}
        onConfirm={() => void handleRegenerate()}
      />
      <Card>
        <SectionHeader
          icon={InstagramGlyph}
          title={t("settings.platform.metaTitle")}
          description={t("settings.platform.metaDescription")}
          action={
            settings.metaConfigured ? (
              <Badge variant="success">
                {t("settings.platform.metaStatusOn")}
              </Badge>
            ) : (
              <Badge variant="muted">
                {t("settings.platform.metaStatusOff")}
              </Badge>
            )
          }
        />
        <CardContent>
          <form className="space-y-5" onSubmit={handleSave}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="meta-app-id">
                  {t("settings.platform.metaAppId")}
                </label>
                <Input
                  id="meta-app-id"
                  value={form.appId}
                  onChange={(e) => patch({ appId: e.target.value })}
                  inputMode="numeric"
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  {t("settings.platform.metaAppIdHint")}
                </p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="meta-config">
                  {t("settings.platform.metaLoginConfigId")}
                </label>
                <Input
                  id="meta-config"
                  value={form.loginConfigId}
                  onChange={(e) => patch({ loginConfigId: e.target.value })}
                  inputMode="numeric"
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  {t("settings.platform.metaLoginConfigIdHint")}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium" htmlFor="meta-secret">
                    {t("settings.platform.metaAppSecret")}
                  </label>
                  {settings.metaAppSecretHint ? (
                    <Badge variant="success">
                      {t("settings.platform.configured")}
                    </Badge>
                  ) : (
                    <Badge variant="muted">
                      {t("settings.platform.notConfigured")}
                    </Badge>
                  )}
                </div>
                <PasswordInput
                  id="meta-secret"
                  autoComplete="off"
                  placeholder={
                    settings.metaAppSecretHint ??
                    t("settings.platform.metaAppSecretPlaceholder")
                  }
                  value={form.appSecret}
                  onChange={(e) => patch({ appSecret: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("settings.platform.metaAppSecretHint")}
                </p>
                {settings.metaAppSecretHint && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto px-0 text-destructive"
                    onClick={handleClearSecret}
                  >
                    {t("settings.platform.metaClearSecret")}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-4 rounded-lg bg-muted/40 p-4">
              <p className="text-sm font-medium">
                {t("settings.platform.metaUrlsTitle")}
              </p>
              <CopyRow
                label={t("settings.platform.metaRedirectUrl")}
                hint={t("settings.platform.metaRedirectUrlHint")}
                value={settings.metaRedirectUrl}
                missing={t("settings.platform.metaUrlMissing")}
              />
              <CopyRow
                label={t("settings.platform.metaWebhookUrl")}
                hint={t("settings.platform.metaWebhookUrlHint")}
                value={settings.metaWebhookUrl}
                missing={t("settings.platform.metaUrlMissing")}
              />
              <CopyRow
                label={t("settings.platform.metaVerifyToken")}
                hint={t("settings.platform.metaVerifyTokenHint")}
                value={settings.metaWebhookVerifyToken}
                missing={t("settings.platform.metaVerifyTokenMissing")}
                extra={
                  settings.metaWebhookVerifyToken ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto px-0"
                      onClick={() => setConfirmRegenerate(true)}
                      disabled={updatePlatform.isPending}
                    >
                      <RefreshCw className="size-3.5" />
                      {t("settings.platform.metaRegenerate")}
                    </Button>
                  ) : null
                }
              />
            </div>

            <Button type="submit" disabled={updatePlatform.isPending}>
              {t("settings.platform.metaSave")}
            </Button>
          </form>
        </CardContent>
      </Card>
      <MetaWebhookJournalCard />
    </div>
  );
}

/**
 * Meta'dan kelgan oxirgi webhook'lar — server jurnaliga kirmasdan «Test»
 * keldimi va imzo to'g'rimi, shu yerdan ko'rinadi.
 */
function MetaWebhookJournalCard() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useMetaWebhookJournal();
  const entries = data ?? [];
  return (
    <Card>
      <SectionHeader
        icon={Activity}
        title={t("settings.platform.metaJournalTitle")}
        description={t("settings.platform.metaJournalHint")}
      />
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("settings.platform.metaJournalEmpty")}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {entries.map((e) => (
              <li
                key={e.at + e.summary}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm"
              >
                <span className="tabular-nums text-muted-foreground">
                  {formatDateTime(e.at)}
                </span>
                {e.outcome === "ok" ? (
                  <Badge variant="success">
                    {t("settings.platform.metaJournalOk")}
                  </Badge>
                ) : e.outcome === "bad_signature" ? (
                  <Badge variant="danger">
                    {t("settings.platform.metaJournalBadSignature")}
                  </Badge>
                ) : (
                  <Badge variant="danger">
                    {t("settings.platform.metaJournalError")}
                  </Badge>
                )}
                <span
                  className="min-w-0 flex-1 truncate font-mono text-xs"
                  title={e.summary}
                >
                  {e.summary}
                </span>
                {e.outcome === "ok" ? (
                  <span className="text-xs text-muted-foreground">
                    {e.stored > 0
                      ? t("settings.platform.metaJournalStored", {
                          count: e.stored,
                        })
                      : t("settings.platform.metaJournalNotStored")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function CopyRow({
  label,
  hint,
  value,
  missing,
  extra,
}: {
  label: string;
  hint: string;
  value: string | null;
  missing: string;
  extra?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      appToast.success("settings.platform.metaCopied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t("settings.platform.metaCopyFailed"));
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <div className="flex gap-2">
        <Input
          readOnly
          value={value ?? missing}
          className="bg-background font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={copy}
          disabled={!value}
          aria-label={t("common.actions.copy")}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {extra}
    </div>
  );
}
