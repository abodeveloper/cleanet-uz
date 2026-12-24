import { useState } from "react";
import {
  AudioLines,
  type LucideIcon,
  MessagesSquare,
  RotateCcw,
  Sparkles,
  Wallet,
} from "lucide-react";
import { InfoCallout, SectionHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { useSetCompanyAiControl } from "@/modules/companies";
import { usePlatformSettings } from "@/modules/platform-settings/hooks";

/**
 * Super admin: korxonada AI yordamchini yoqish/o'chirish (o'chirgich
 * sarlavhada) va korxonaga ALOHIDA chegaralar — oylik summa ($) va bir
 * kishiga kunlik maksimum. Har chegara o'z ramkasida: amaldagi qiymat katta
 * raqam bilan, «Umumiy» / «Alohida» belgisi, maydon va nima uchunligi.
 * Bo'sh qiymat — platforma sozlamasidagi umumiy raqam.
 */
export function CompanyAiCard({
  id,
  enabled,
  monthlyUsd,
  planMonthlyUsd = null,
  dailyUser,
  planDailyUser = null,
  talkMinutes = 0,
  ownKey = false,
  className,
}: {
  id: string;
  className?: string;
  enabled: boolean;
  /** Korxonaga alohida berilgan qiymat; `null` — platforma umumiy qiymati. */
  monthlyUsd: number | null;
  /** Tarif qiymati; alohida bo'sh bo'lsa shu ishlaydi (`null` — platformaniki). */
  planMonthlyUsd?: number | null;
  /** Korxonaga alohida kunlik maksimum; `null` — platformaniki. */
  dailyUser: number | null;
  /** Tarifning kunlik maksimumi; alohida bo'sh bo'lsa shu ishlaydi. */
  planDailyUser?: number | null;
  /** Ovozli suhbat: bir kishiga kunlik daqiqa; 0 — o'chiq. */
  talkMinutes?: number;
  /** Korxona o'z kalitini ishlatadi — ikkala chegara ham ishlamaydi. */
  ownKey?: boolean;
}) {
  const { t } = useTranslation();
  const save = useSetCompanyAiControl(id);
  const { data: platform } = usePlatformSettings(true);

  return (
    <Card className={className}>
      <SectionHeader
        icon={Sparkles}
        title={t("companies.ai.title")}
        description={t(enabled ? "companies.ai.onHint" : "companies.ai.offHint")}
        action={
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "text-sm font-medium",
                enabled ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {t(enabled ? "companies.ai.on" : "companies.ai.off")}
            </span>
            <Switch
              checked={enabled}
              disabled={save.isPending}
              onCheckedChange={(aiEnabled) => save.mutate({ aiEnabled })}
              aria-label={t("companies.ai.assistant")}
            />
          </div>
        }
      />
      <CardContent className="space-y-4">
        {/* Raqam tursa-yu ishlamasa — «30 ↔ 20» kabi nomuvofiqlik: o'z
            kalitida pulni korxona to'laydi, chegara Cleanet'niki emas. */}
        {ownKey && (
          <InfoCallout tone="info" title={t("companies.ai.ownKeyTitle")}>
            {t("companies.ai.ownKeyHint")}
          </InfoCallout>
        )}
        <div
          className={cn(
            "grid gap-4",
            (!enabled || ownKey) && "opacity-60",
          )}
        >
          <LimitTile
            icon={Wallet}
            title={t("companies.ai.budgetTitle")}
            hint={t("companies.ai.budgetHint")}
            own={monthlyUsd}
            common={planMonthlyUsd ?? platform?.aiMonthlyCompanyUsd ?? null}
            commonFromPlan={planMonthlyUsd != null}
            format={(n) => `$${n.toFixed(2)}`}
            prefix="$"
            decimals
            pending={save.isPending}
            onSave={(value, done) =>
              save.mutate({ aiMonthlyUsd: value }, { onSuccess: done })
            }
          />
          <LimitTile
            icon={MessagesSquare}
            title={t("companies.ai.dailyTitle")}
            hint={t("companies.ai.dailyHint")}
            own={dailyUser}
            common={planDailyUser ?? platform?.aiDailyUserLimit ?? null}
            commonFromPlan={planDailyUser != null}
            format={(n) => t("companies.ai.dailyValue", { count: String(n) })}
            suffix={t("companies.ai.dailyUnit")}
            pending={save.isPending}
            onSave={(value, done) =>
              save.mutate({ aiDailyUserLimit: value }, { onSuccess: done })
            }
          />
        </div>
        {/* O'z kalitida ham ishlaydi: daqiqani baribir Cleanet beradi. */}
        <div className={cn("grid gap-4", !enabled && "opacity-60")}>
          <LimitTile
            icon={AudioLines}
            title={t("companies.ai.talkTitle")}
            hint={t("companies.ai.talkHint")}
            own={talkMinutes > 0 ? talkMinutes : null}
            common={0}
            zeroText={t("companies.ai.talkOff")}
            format={(n) => t("companies.ai.talkValue", { count: String(n) })}
            pending={save.isPending}
            onSave={(value, done) =>
              save.mutate({ aiTalkMinutes: value ?? 0 }, { onSuccess: done })
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Bitta chegara: amaldagi qiymat, manbasi (umumiy / alohida), maydon va
 * saqlash. Bo'sh — platformaning umumiy raqami, 0 — cheklanmagan.
 */
export function LimitTile({
  icon: Icon,
  title,
  hint,
  own,
  common,
  commonFromPlan = false,
  zeroText,
  format,
  prefix,
  suffix,
  decimals = false,
  pending,
  onSave,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  own: number | null;
  common: number | null;
  /** `common` tarifdan keladi (platformadan emas) — belgi va matn shunga mos. */
  commonFromPlan?: boolean;
  /** 0 nimani bildiradi (odatda «cheklanmagan»). */
  zeroText?: string;
  format: (n: number) => string;
  prefix?: string;
  suffix?: string;
  decimals?: boolean;
  pending: boolean;
  onSave: (value: number | null, done: () => void) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);

  const value = draft ?? (own != null ? String(own) : "");
  const parsed = value.trim() === "" ? null : Number(value.replace(",", "."));
  const invalid =
    parsed != null &&
    (!Number.isFinite(parsed) ||
      parsed < 0 ||
      (!decimals && !Number.isInteger(parsed)));
  const changed = draft != null && parsed !== own;

  const text = (n: number) =>
    n > 0 ? format(n) : (zeroText ?? t("companies.ai.unlimited"));
  const effective = own ?? common;
  const isOwn = own != null;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border/70 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
            <Icon className="size-4" />
          </span>
          <h3 className="text-sm font-semibold">{title}</h3>
        </div>
        {!zeroText && <Badge variant={isOwn ? "info" : "muted"}>
          {t(
            isOwn
              ? "companies.ai.ownBadge"
              : commonFromPlan
                ? "companies.ai.planBadge"
                : "companies.ai.commonBadge",
          )}
        </Badge>}
      </div>

      <p className="text-2xl font-semibold tabular-nums tracking-tight">
        {effective != null ? text(effective) : "—"}
      </p>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          {prefix && (
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
              {prefix}
            </span>
          )}
          <Input
            inputMode={decimals ? "decimal" : "numeric"}
            className={cn(
              "tabular-nums",
              prefix && "pl-7",
              suffix && "pr-10",
            )}
            value={value}
            placeholder={
              zeroText && common === 0
                ? zeroText
                : common != null
                ? t(
                    commonFromPlan
                      ? "companies.ai.placeholderPlan"
                      : "companies.ai.placeholderCommon",
                    { value: String(common) },
                  )
                : ""
            }
            aria-label={title}
            aria-invalid={invalid || undefined}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && changed && !invalid && !pending) {
                onSave(parsed, () => setDraft(null));
              }
            }}
          />
          {suffix && (
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
              {suffix}
            </span>
          )}
        </div>
        <Button
          disabled={!changed || invalid || pending}
          onClick={() => onSave(parsed, () => setDraft(null))}
        >
          {t("common.actions.save")}
        </Button>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>

      {isOwn && !zeroText && (
        <button
          type="button"
          className="mt-auto inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          disabled={pending}
          onClick={() => onSave(null, () => setDraft(null))}
        >
          <RotateCcw className="size-3.5" />
          {common != null
            ? t(commonFromPlan ? "companies.ai.resetToPlan" : "companies.ai.resetTo", {
                value: text(common),
              })
            : t("companies.ai.budgetReset")}
        </button>
      )}
    </section>
  );
}
