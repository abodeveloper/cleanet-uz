import { useState } from "react";
import { Check, MessageSquareText, Percent, Send, Settings2, Type, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, InfoCallout, SectionHeader } from "@/components/common";
import { SmsUsageMeter } from "@/components/notifications/SmsUsageMeter";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";
import { formatMoney } from "@/lib/number-format";
import { cn } from "@/lib/utils";
import {
  useCompanySms,
  useSetCompanySmsControl,
  useSetCompanySmsName,
  type CompanySmsOverview,
} from "@/modules/companies";
import { appToast } from "@/lib/app-toast";
import { Button } from "@/components/ui/button";
import { LimitTile } from "./CompanyAiCard";

type StatusTone = "on" | "idle" | "off";

/**
 * Super admin: korxonaga SMS ruxsati (o'chirgich sarlavhada), shu oy sarfi
 * (korxonaning «SMS» sahifasi bilan BITTA o'lchagich — `SmsUsageMeter`),
 * alohida oylik chegara (`LimitTile`, `CompanyAiCard` naqshi) va korxona
 * O'ZI tanlagani — kimga va qaysi SMS'lar (faqat ko'rish).
 */
export function CompanySmsCard({ id, className }: { id: string; className?: string }) {
  const { t } = useTranslation();
  const { data } = useCompanySms(id);
  const save = useSetCompanySmsControl(id);
  if (!data) return null;
  const allowed = data.allowed;
  const atCost = data.billing === "at_cost";

  const [statusKey, tone]: [string, StatusTone] =
    data.off === "platform"
      ? ["companies.sms.pillPlatformOff", "off"]
      : !allowed
        ? ["companies.sms.pillNotAllowed", "off"]
        : data.enabled
          ? ["companies.sms.pillOn", "on"]
          : ["companies.sms.pillCompanyOff", "idle"];

  return (
    <Card className={className}>
      <SectionHeader
        icon={MessageSquareText}
        title={t("companies.sms.title")}
        description={t(allowed ? "companies.sms.allowedHint" : "companies.sms.notAllowedHint")}
        action={
          <div className="flex items-center gap-2.5">
            <span className={cn("text-sm font-medium", allowed ? "text-foreground" : "text-muted-foreground")}>
              {t(allowed ? "companies.sms.allowed" : "companies.sms.notAllowed")}
            </span>
            <Switch
              checked={allowed}
              disabled={save.isPending}
              onCheckedChange={(smsAllowed) => save.mutate({ smsAllowed })}
              aria-label={t("companies.sms.title")}
            />
          </div>
        }
      />
      <CardContent className="space-y-4">
        {data.off === "platform" && (
          <InfoCallout tone="warning">{t("companies.sms.platformOffHint")}</InfoCallout>
        )}
        <div className={cn("grid gap-4", !allowed && "opacity-60")}>
          <section className="flex flex-col gap-4 rounded-xl border border-border/70 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
                  <Send className="size-4" />
                </span>
                <h3 className="text-sm font-semibold">{t("companies.sms.usageTitle")}</h3>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
                  tone === "on"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                    : tone === "idle"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400"
                      : "bg-muted text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    tone === "on" ? "bg-emerald-500" : tone === "idle" ? "bg-amber-500" : "bg-muted-foreground/50",
                  )}
                />
                {t(statusKey)}
              </span>
            </div>
            <SmsUsageMeter
              used={data.used}
              limit={data.limit}
              notSent={data.notSent}
              fromBalance={data.paidBy?.balance ?? 0}
            />
          </section>
          {!atCost && (
          <LimitTile
            icon={MessageSquareText}
            title={t("companies.sms.limitTitle")}
            hint={t("companies.sms.limitHint")}
            own={data.ownLimit}
            common={data.planLimit ?? data.platformLimit}
            commonFromPlan={data.planLimit != null}
            format={(n) => t("companies.sms.limitValue", { count: String(n) })}
            suffix={t("companies.sms.limitUnit")}
            pending={save.isPending}
            onSave={(value, done) => save.mutate({ smsMonthlyLimit: value }, { onSuccess: done })}
          />
          )}
        </div>

        {allowed && <SmsBillingTile id={id} data={data} />}

        {/* `key` — saqlangan foiz o'zgarsa maydon yangi qiymatdan boshlanadi. */}
        {allowed && <SmsMarkupTile key={String(data.ownMarkupPct ?? "")} id={id} data={data} />}

        {/* `key` — saqlangan nom o'zgarsa maydon yangi qiymatdan boshlanadi. */}
        {allowed && <SmsNameTile key={data.smsName ?? ""} id={id} data={data} />}

        {/* Korxona o'zi tanlagani — super admin faqat ko'radi. */}
        {allowed && data.enabled && (
          <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
                <Settings2 className="size-4" />
              </span>
              <h3 className="text-sm font-semibold">{t("companies.sms.choiceTitle")}</h3>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground">{t("companies.sms.audienceLabel")}</dt>
              <dd className="font-medium">
                {t(
                  data.alsoTelegram
                    ? "notificationSettings.customerSms.audience.everyone.title"
                    : "notificationSettings.customerSms.audience.noTelegram.title",
                )}
              </dd>
              <dt className="text-muted-foreground">{t("companies.sms.groupsLabel")}</dt>
              <dd className="flex flex-wrap gap-1.5">
                {data.allGroups.map((g) => {
                  const on = data.groups.includes(g);
                  return (
                    <span
                      key={g}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                        on ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground line-through",
                      )}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                      {t(`notificationSettings.customerSms.groups.${g}.title`)}
                    </span>
                  );
                })}
              </dd>
            </dl>
          </section>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * SMS'dagi qisqa nom — rahbarning «Sozlamalar → SMS» dagi maydoni bilan BITTA
 * qoida (server `setSmsName`): saqlangach kod shablonlari shu nom bilan
 * Eskiz'ga yuboriladi. Super admin har korxonaga rahbar hisobisiz qo'yadi.
 */
function SmsNameTile({ id, data }: { id: string; data: CompanySmsOverview }) {
  const { t } = useTranslation();
  const save = useSetCompanySmsName(id);
  const saved = data.smsName ?? "";
  const [value, setValue] = useState(saved);
  const max = data.smsNameMax ?? 24;
  const changed = value.trim() !== saved;

  return (
    <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
          <Type className="size-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{t("notificationSettings.customerSms.nameTitle")}</h3>
          <p className="text-xs text-muted-foreground">
            {t("notificationSettings.customerSms.nameHint", { max })}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={value}
          maxLength={max}
          placeholder={data.companyName ?? ""}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          type="button"
          disabled={!changed || save.isPending}
          onClick={() =>
            save.mutate(value.trim(), {
              onSuccess: () => appToast.success("companies.sms.nameSaved"),
              onError: appToast.fromError,
            })
          }
        >
          {t("common.actions.save")}
        </Button>
      </div>
      <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
        <span className="font-semibold">
          {(value.trim() || data.smsNameShown || "").slice(0, max)}:
        </span>{" "}
        <span className="text-muted-foreground">
          {t("notificationSettings.customerSms.namePreviewTail")}
        </span>
      </p>
    </section>
  );
}

/**
 * Korxonaga SMS ustamasi (2026-12-05, egasi: «ba'zisida bor, ba'zisida yo'q»).
 * Bo'sh — umumiy foiz (tannarx rejimida 0). Rahbar foizni ko'rmaydi — uning
 * ekranida faqat bir SMS narxi «taxminan». `LimitTile` emas: u 0 ni
 * «cheklanmagan» deb ko'rsatadi, ustamada 0 — haqiqiy qiymat.
 */
function SmsMarkupTile({ id, data }: { id: string; data: CompanySmsOverview }) {
  const { t } = useTranslation();
  const save = useSetCompanySmsControl(id);
  const saved = data.ownMarkupPct != null ? String(data.ownMarkupPct) : "";
  const [value, setValue] = useState(saved);
  const common = data.billing === "at_cost" ? 0 : (data.platformMarkupPct ?? 20);
  const parsed = value.trim() === "" ? null : Number(value);
  const invalid = parsed != null && (!Number.isInteger(parsed) || parsed < 0 || parsed > 500);
  const changed = value.trim() !== saved;
  return (
    <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
            <Percent className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">{t("companies.sms.markupTitle")}</h3>
            <p className="text-xs text-muted-foreground">
              {t("companies.sms.markupHint", { pct: common })}
            </p>
          </div>
        </div>
        {data.markupPct != null && (
          <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums">
            {t("companies.sms.markupNow", { pct: data.markupPct })}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="number"
          min={0}
          max={500}
          inputMode="numeric"
          className="tabular-nums sm:max-w-40"
          value={value}
          placeholder={`${common} %`}
          aria-invalid={invalid || undefined}
          aria-label={t("companies.sms.markupTitle")}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          type="button"
          disabled={!changed || invalid || save.isPending}
          onClick={() => save.mutate({ smsMarkupPct: parsed })}
        >
          {t("common.actions.save")}
        </Button>
      </div>
    </section>
  );
}

/** Shu summadan kam qolsa ogohlantiradi (≈ 50 ta bir qismli SMS). */
const LOW_BALANCE = 20_000; // backend `SMS_BALANCE_LOW` bilan bir

/**
 * Hisob turi: avval tarifdagi tekin qism, keyin balans (`included`) yoki tekin
 * qismsiz hamma SMS korxona balansidan (`sms_billing = at_cost`, ustama
 * standart 0). Yoqishda so'raladi: balans bo'sh bo'lsa SMS'lar darhol to'xtaydi
 * (faqat kirish kodlari ketadi).
 */
function SmsBillingTile({ id, data }: { id: string; data: CompanySmsOverview }) {
  const { t } = useTranslation();
  const save = useSetCompanySmsControl(id);
  const [confirm, setConfirm] = useState(false);
  const atCost = data.billing === "at_cost";
  const balance = data.balance ?? 0;
  return (
    <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
            <Wallet className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">{t("companies.sms.billingTitle")}</h3>
            <p className="text-xs text-muted-foreground">
              {t(atCost ? "companies.sms.billingAtCostHint" : "companies.sms.billingIncludedHint")}
            </p>
          </div>
        </div>
        <Switch
          checked={atCost}
          disabled={save.isPending}
          onCheckedChange={(on) => (on ? setConfirm(true) : save.mutate({ smsBilling: "included" }))}
          aria-label={t("companies.sms.billingSwitch")}
        />
      </div>
      {(atCost || balance > 0 || (data.paidBy?.balance ?? 0) > 0) && (
        <p className="text-sm">
          <span className="text-muted-foreground">{t("smsBalance.balance")}: </span>
          <span className="font-semibold tabular-nums">{formatMoney(balance)}</span>
          {data.noBalance ? (
            <span className="text-muted-foreground">
              {" · "}
              {t("companies.sms.noBalanceCount", { count: data.noBalance })}
            </span>
          ) : null}
        </p>
      )}
      {(atCost || (data.paidBy?.balance ?? 0) > 0) && balance < LOW_BALANCE && (
        <InfoCallout tone="warning">{t("companies.sms.billingLow")}</InfoCallout>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("companies.sms.billingConfirmTitle")}
        description={t("companies.sms.billingConfirmText")}
        confirmLabel={t("companies.sms.billingConfirm")}
        confirmVariant="default"
        isLoading={save.isPending}
        onConfirm={() => save.mutate({ smsBilling: "at_cost" }, { onSuccess: () => setConfirm(false) })}
      />
    </section>
  );
}
