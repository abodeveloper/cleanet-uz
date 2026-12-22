import { lowerFirst } from "@/modules/text/join-text";
import { useState } from "react";
import { ChevronRight, MessageSquareText, Pencil, Settings2, Type, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { ChoiceRow, SectionHeader } from "@/components/common";
import { SmsMonthCard } from "@/components/notifications/CustomerSmsSummary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";
import { formatMoney, formatNumber } from "@/lib/number-format";
import { cn } from "@/lib/utils";
import { appToast } from "@/lib/app-toast";
import {
  useCompanySms,
  useSetCompanySmsControl,
  useSetCompanySmsName,
  type CompanySmsOverview,
} from "@/modules/companies";
import type { CustomerSmsOverview } from "@/modules/notifications";
import { useCompanySmsBalance } from "@/modules/sms-balance";

const S = "companies.sms";

/**
 * Super admin: korxona SMS'i BITTA oynada (2026-12-05, egasi tasdiqlagan maket):
 * tepada bir qator xulosa va ruxsat; «Shartlar» — faqat o'qish, o'zgartirish
 * «Tahrirlash» oynasida (tekin SMS to'rt tanlov — «Tannarxda» o'chirgichi
 * ham shu yerda; ustama); «Bu oy» — rahbar ko'radigan karta; «Balans» —
 * qo'lda qo'shish va tarix (ilgari «Chegaralar» da alohida qator edi);
 * korxona o'zi tanlagani — faqat ko'rish (nomni super admin ham qo'yadi).
 */
export function CompanySmsCard({ id, className }: { id: string; className?: string }) {
  const { t } = useTranslation();
  const { data } = useCompanySms(id);
  const save = useSetCompanySmsControl(id);
  if (!data) return null;
  const allowed = data.allowed;
  const limit = data.billing === "at_cost" ? 0 : data.limit;
  const verdict =
    data.off === "platform"
      ? t(`${S}.v.platformOff`)
      : !allowed
        ? t(`${S}.v.notAllowed`)
        : !data.enabled
          ? t(`${S}.v.companyOff`)
          : limit > 0
            ? t(`${S}.v.onQuota`, {
                used: formatNumber(data.used),
                left: formatNumber(Math.max(0, limit - data.used)),
                balance: formatMoney(data.balance ?? 0),
              })
            : t(`${S}.v.on`, { used: formatNumber(data.used), balance: formatMoney(data.balance ?? 0) });

  return (
    <Card className={className}>
      <SectionHeader
        icon={MessageSquareText}
        title={t(`${S}.title`)}
        description={verdict}
        action={
          <label className="flex items-center gap-2.5 text-sm font-medium">
            {t(allowed ? `${S}.allowed` : `${S}.notAllowed`)}
            <Switch
              checked={allowed}
              disabled={save.isPending}
              onCheckedChange={(smsAllowed) => save.mutate({ smsAllowed })}
              aria-label={t(`${S}.title`)}
            />
          </label>
        }
      />
      <CardContent className={cn("space-y-4", !allowed && "opacity-60")}>
        <TermsTile id={id} data={data} />
        <SmsMonthCard
          data={data as unknown as CustomerSmsOverview}
          className="rounded-xl shadow-none ring-1 ring-border/70"
        />
        <BalanceLine id={id} />
        {allowed && <SmsNameTile key={data.smsName ?? ""} id={id} data={data} />}
        {allowed && data.enabled && (
          <Tile icon={Settings2} title={t(`${S}.choiceTitle`)}>
            <dl className="grid gap-x-3 gap-y-2.5 text-sm sm:grid-cols-[11rem_1fr]">
              <dt className="text-muted-foreground">{t(`${S}.audienceLabel`)}</dt>
              <dd className="font-medium">
                {t(
                  data.alsoTelegram
                    ? "notificationSettings.customerSms.audience.everyone.title"
                    : "notificationSettings.customerSms.audience.noTelegram.title",
                )}
              </dd>
              <dt className="text-muted-foreground">{t("customerMessages.channels.codes")}</dt>
              <dd className="font-medium">
                {t(data.groups.includes("codes") ? `${S}.codesOn` : `${S}.codesOff`)}
              </dd>
            </dl>
          </Tile>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Balans — bir qator: pul va harakatlar «Obuna va to'lovlar» da (2026-12-05,
 * egasi: to'lov va tarix sozlama oynasiga tiqilmasin).
 */
function BalanceLine({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data } = useCompanySmsBalance(id);
  if (!data) return null;
  const count =
    data.serviceSmsPrice && data.serviceSmsPrice > 0
      ? Math.floor(Math.max(0, data.balance) / data.serviceSmsPrice)
      : null;
  return (
    <Link
      to={`/companies/${id}?tab=subscription`}
      className="flex items-center gap-3 rounded-xl border border-border/70 p-4 transition-colors hover:bg-muted/40 sm:px-5"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
        <Wallet className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {t("smsBalance.adminTitle")}: {formatMoney(data.balance)}
          {count !== null ? (
            <span className="font-normal text-muted-foreground">
              {" "}
              ({lowerFirst(t("customerMessages.balance.enough", { count: formatNumber(count) }))})
            </span>
          ) : null}
        </span>
        <span className="block text-xs text-muted-foreground">{t(`${S}.balanceWhere`)}</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function Tile({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: typeof MessageSquareText;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
            <Icon className="size-4" />
          </span>
          <h3 className="text-sm font-semibold">{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

type QuotaMode = "plan" | "custom" | "unlimited" | "none";

function quotaModeOf(data: CompanySmsOverview): QuotaMode {
  if (data.billing === "at_cost") return "none";
  if (data.ownLimit == null) return "plan";
  return data.ownLimit === 0 ? "unlimited" : "custom";
}

/**
 * «Shartlar» — tekin SMS, tekin tugagach nima bo'ladi, korxonaga 1 SMS narxi
 * (ustama bilan). Faqat o'qish; «Tahrirlash» — oyna.
 */
function TermsTile({ id, data }: { id: string; data: CompanySmsOverview }) {
  const { t } = useTranslation();
  const { data: balance } = useCompanySmsBalance(id);
  const [edit, setEdit] = useState(false);
  const mode = quotaModeOf(data);
  const common = data.planLimit ?? data.platformLimit;
  const quotaText =
    mode === "none"
      ? t(`${S}.terms.quotaNone`)
      : mode === "unlimited"
        ? t(`${S}.terms.quotaUnlimited`)
        : mode === "custom"
          ? t(`${S}.terms.quotaCustom`, { count: formatNumber(data.ownLimit ?? 0) })
          : common > 0
            ? t(data.planLimit != null ? `${S}.terms.quotaPlan` : `${S}.terms.quotaCommon`, {
                count: formatNumber(common),
              })
            : t(`${S}.terms.quotaUnlimited`);
  const markup = data.markupPct ?? balance?.markupPct ?? 0;
  const markupText =
    data.ownMarkupPct != null
      ? t(`${S}.terms.markupOwn`, { pct: markup, common: data.platformMarkupPct ?? 20 })
      : t(`${S}.terms.markupCommon`, { pct: markup });
  return (
    <Tile
      icon={Pencil}
      title={t(`${S}.terms.title`)}
      action={
        <Button type="button" size="sm" variant="outline" onClick={() => setEdit(true)}>
          {t("common.actions.edit")}
        </Button>
      }
    >
      <dl className="grid gap-x-3 gap-y-2.5 text-sm sm:grid-cols-[11rem_1fr]">
        <dt className="text-muted-foreground">{t(`${S}.terms.quota`)}</dt>
        <dd className="font-medium">{quotaText}</dd>
        <dt className="text-muted-foreground">{t(`${S}.terms.after`)}</dt>
        <dd className="font-medium">
          {t(mode === "unlimited" ? `${S}.terms.afterNever` : `${S}.terms.afterBalance`)}
        </dd>
        <dt className="text-muted-foreground">{t(`${S}.terms.perSms`)}</dt>
        <dd>
          <span className="font-medium">
            {t("customerMessages.approx", { sum: formatMoney(balance?.serviceSmsPrice ?? 0) })}
          </span>{" "}
          <span className="text-muted-foreground">({markupText})</span>
        </dd>
        <dt className="text-muted-foreground">{t(`${S}.terms.perPromo`)}</dt>
        <dd className="font-medium">
          {t("customerMessages.approx", { sum: formatMoney(balance?.promoSmsPrice ?? 0) })}
        </dd>
        <dt className="text-muted-foreground">{t(`${S}.terms.promoMax`)}</dt>
        <dd className="font-medium">
          {data.ownPromoMax != null
            ? t(`${S}.terms.promoMaxOwn`, { count: data.ownPromoMax })
            : t(`${S}.terms.promoMaxCommon`, { count: data.platformPromoMax ?? 2 })}
        </dd>
      </dl>
      <p className="text-xs text-muted-foreground">{t(`${S}.terms.ownerSees`)}</p>
      {edit && <TermsDialog id={id} data={data} mode={mode} onClose={() => setEdit(false)} />}
    </Tile>
  );
}

function TermsDialog({
  id,
  data,
  mode: initialMode,
  onClose,
}: {
  id: string;
  data: CompanySmsOverview;
  mode: QuotaMode;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSetCompanySmsControl(id);
  const [mode, setMode] = useState<QuotaMode>(initialMode);
  const [custom, setCustom] = useState(
    initialMode === "custom" ? String(data.ownLimit ?? "") : "",
  );
  const [ownMarkup, setOwnMarkup] = useState(data.ownMarkupPct != null);
  const [markup, setMarkup] = useState(String(data.ownMarkupPct ?? data.platformMarkupPct ?? 20));
  // Bir mijozga 30 kunda xabarnoma SMS'i — shu korxonaga alohida (2026-12-06).
  const [ownPromo, setOwnPromo] = useState(data.ownPromoMax != null);
  const [promo, setPromo] = useState(String(data.ownPromoMax ?? data.platformPromoMax ?? 2));
  const common = data.planLimit ?? data.platformLimit;
  const customN = Number(custom);
  const markupN = Number(markup);
  const promoN = Number(promo);
  const invalid =
    (mode === "custom" && !(Number.isInteger(customN) && customN > 0)) ||
    (ownMarkup && !(Number.isInteger(markupN) && markupN >= 0 && markupN <= 500)) ||
    (ownPromo && !(Number.isInteger(promoN) && promoN >= 1 && promoN <= 30));
  const commonMarkup = mode === "none" ? 0 : (data.platformMarkupPct ?? 20);

  const submit = () => {
    save.mutate(
      {
        smsBilling: mode === "none" ? "at_cost" : "included",
        ...(mode === "plan" ? { smsMonthlyLimit: null } : {}),
        ...(mode === "custom" ? { smsMonthlyLimit: customN } : {}),
        ...(mode === "unlimited" ? { smsMonthlyLimit: 0 } : {}),
        smsMarkupPct: ownMarkup ? markupN : null,
        smsPromoMonthlyMax: ownPromo ? promoN : null,
      },
      {
        onSuccess: onClose,
      },
    );
  };

  const quotaChoices: { key: QuotaMode; title: string; hint: string }[] = [
    {
      key: "plan",
      title:
        common > 0
          ? t(data.planLimit != null ? `${S}.terms.quotaPlan` : `${S}.terms.quotaCommon`, {
              count: formatNumber(common),
            })
          : t(`${S}.terms.quotaUnlimited`),
      hint: t(`${S}.edit.planHint`),
    },
    { key: "custom", title: t(`${S}.edit.custom`), hint: t(`${S}.edit.customHint`) },
    { key: "unlimited", title: t(`${S}.terms.quotaUnlimited`), hint: t(`${S}.edit.unlimitedHint`) },
    { key: "none", title: t(`${S}.terms.quotaNone`), hint: t(`${S}.edit.noneHint`) },
  ];

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${S}.edit.title`)}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">{t(`${S}.terms.quota`)}</legend>
          <div role="radiogroup" className="grid gap-2">
            {quotaChoices.map((c) => (
              <ChoiceRow
                key={c.key}
                checked={mode === c.key}
                title={c.title}
                hint={c.hint}
                onSelect={() => setMode(c.key)}
              >
                {c.key === "custom" && mode === "custom" ? (
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      className="w-32 tabular-nums"
                      aria-label={t(`${S}.edit.custom`)}
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                    />
                    <span className="text-sm text-muted-foreground">{t(`${S}.edit.perMonth`)}</span>
                  </div>
                ) : null}
              </ChoiceRow>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t(`${S}.edit.afterNote`)}</p>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">{t(`${S}.markupTitle`)}</legend>
          <div role="radiogroup" className="grid gap-2">
            <ChoiceRow
              checked={!ownMarkup}
              title={t(`${S}.edit.markupCommon`, { pct: commonMarkup })}
              hint={t(`${S}.edit.markupCommonHint`)}
              onSelect={() => setOwnMarkup(false)}
            />
            <ChoiceRow
              checked={ownMarkup}
              title={t(`${S}.edit.markupOwn`)}
              hint={t(`${S}.edit.markupOwnHint`)}
              onSelect={() => setOwnMarkup(true)}
            >
              {ownMarkup ? (
                <div className="mt-2 flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={500}
                    inputMode="numeric"
                    className="w-24 tabular-nums"
                    aria-label={t(`${S}.markupTitle`)}
                    value={markup}
                    onChange={(e) => setMarkup(e.target.value)}
                  />
                  <span className="text-sm text-muted-foreground">%</span>
                </div>
              ) : null}
            </ChoiceRow>
          </div>
          <p className="text-xs text-muted-foreground">{t(`${S}.terms.ownerSees`)}</p>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">{t(`${S}.terms.promoMax`)}</legend>
          <div role="radiogroup" className="grid gap-2">
            <ChoiceRow
              checked={!ownPromo}
              title={t(`${S}.edit.promoCommon`, { count: data.platformPromoMax ?? 2 })}
              hint={t(`${S}.edit.promoCommonHint`)}
              onSelect={() => setOwnPromo(false)}
            />
            <ChoiceRow
              checked={ownPromo}
              title={t(`${S}.edit.markupOwn`)}
              hint={t(`${S}.edit.promoOwnHint`)}
              onSelect={() => setOwnPromo(true)}
            >
              {ownPromo ? (
                <div className="mt-2 flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    inputMode="numeric"
                    className="w-24 tabular-nums"
                    aria-label={t(`${S}.terms.promoMax`)}
                    value={promo}
                    onChange={(e) => setPromo(e.target.value)}
                  />
                  <span className="text-sm text-muted-foreground">{t(`${S}.edit.promoUnit`)}</span>
                </div>
              ) : null}
            </ChoiceRow>
          </div>
        </fieldset>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.actions.cancel")}
          </Button>
          <Button type="button" disabled={invalid || save.isPending} onClick={submit}>
            {t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * SMS'dagi qisqa nom — rahbarning maydoni bilan BITTA qoida (server
 * `setSmsName`). Super admin har korxonaga rahbar hisobisiz qo'yadi.
 */
function SmsNameTile({ id, data }: { id: string; data: CompanySmsOverview }) {
  const { t } = useTranslation();
  const save = useSetCompanySmsName(id);
  const saved = data.smsName ?? "";
  const [value, setValue] = useState(saved);
  const max = data.smsNameMax ?? 24;
  const changed = value.trim() !== saved;
  return (
    <Tile icon={Type} title={t("notificationSettings.customerSms.nameTitle")}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={value}
          maxLength={max}
          placeholder={data.companyName ?? ""}
          aria-label={t("notificationSettings.customerSms.nameTitle")}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!changed || save.isPending}
          onClick={() =>
            save.mutate(value.trim(), {
              onSuccess: () => appToast.success(`${S}.nameSaved`),
              onError: appToast.fromError,
            })
          }
        >
          {t("common.actions.save")}
        </Button>
      </div>
      <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
        <span className="font-semibold">{(value.trim() || data.smsNameShown || "").slice(0, max)}:</span>{" "}
        <span className="text-muted-foreground">{t("notificationSettings.customerSms.namePreviewTail")}</span>
      </p>
    </Tile>
  );
}
