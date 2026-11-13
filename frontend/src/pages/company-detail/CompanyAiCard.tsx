import { useState } from "react";
import { type LucideIcon, MessagesSquare, Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { useSetCompanyAiControl } from "@/modules/companies";
import { usePlatformSettings } from "@/modules/platform-settings/hooks";

/**
 * Super admin: korxonada AI yordamchini yoqish/o'chirish va korxonaga
 * ALOHIDA chegaralar — oylik summa ($) va bir kishiga kunlik maksimum.
 * Bo'sh qiymat — platforma sozlamasidagi umumiy raqam. AI hozircha tarif
 * ichida — o'chirgich keyinroq uni alohida pullik qism qilish uchun.
 */
export function CompanyAiCard({
  id,
  enabled,
  monthlyUsd,
  dailyUser,
}: {
  id: string;
  enabled: boolean;
  /** Korxonaga alohida berilgan qiymat; `null` — platforma umumiy qiymati. */
  monthlyUsd: number | null;
  /** Korxonaga alohida kunlik maksimum; `null` — platformaniki. */
  dailyUser: number | null;
}) {
  const { t } = useTranslation();
  const save = useSetCompanyAiControl(id);
  const { data: platform } = usePlatformSettings(true);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("companies.ai.title")}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-medium">
                {t("companies.ai.assistant")}
                <Badge variant={enabled ? "success" : "muted"}>
                  {t(enabled ? "companies.ai.on" : "companies.ai.off")}
                </Badge>
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t(enabled ? "companies.ai.onHint" : "companies.ai.offHint")}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={save.isPending}
            onClick={() => save.mutate({ aiEnabled: !enabled })}
          >
            {t(enabled ? "companies.ai.turnOff" : "companies.ai.turnOn")}
          </Button>
        </div>

        <OverrideRow
          icon={Wallet}
          title={t("companies.ai.budgetTitle")}
          hint={t("companies.ai.budgetHint")}
          own={monthlyUsd}
          common={platform?.aiMonthlyCompanyUsd ?? null}
          format={(n) => `$${n.toFixed(2)}`}
          prefix="$"
          decimals
          pending={save.isPending}
          onSave={(value, done) =>
            save.mutate({ aiMonthlyUsd: value }, { onSuccess: done })
          }
        />
        <OverrideRow
          icon={MessagesSquare}
          title={t("companies.ai.dailyTitle")}
          hint={t("companies.ai.dailyHint")}
          own={dailyUser}
          common={platform?.aiDailyUserLimit ?? null}
          format={(n) => t("companies.ai.dailyValue", { count: String(n) })}
          suffix={t("companies.ai.dailyUnit")}
          pending={save.isPending}
          onSave={(value, done) =>
            save.mutate({ aiDailyUserLimit: value }, { onSuccess: done })
          }
        />
      </CardContent>
    </Card>
  );
}

/**
 * Korxonaga alohida qiymat: bo'sh — platformaning umumiy raqami, 0 —
 * cheklanmagan. «Umumiyga qaytarish» alohida qiymatni olib tashlaydi.
 */
function OverrideRow({
  icon: Icon,
  title,
  hint,
  own,
  common,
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

  const text = (n: number) => (n > 0 ? format(n) : t("companies.ai.unlimited"));
  const current =
    own != null
      ? text(own)
      : common != null
        ? `${text(common)} · ${t("companies.ai.budgetCommon")}`
        : t("companies.ai.budgetCommon");

  return (
    <div className="flex flex-col gap-3 border-t border-border/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {title}: {current}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {hint}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <div className="relative w-28">
          {prefix && (
            <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
              {prefix}
            </span>
          )}
          <Input
            inputMode={decimals ? "decimal" : "numeric"}
            className={prefix ? "pl-6" : suffix ? "pr-8" : undefined}
            value={value}
            placeholder={common != null ? String(common) : ""}
            aria-label={title}
            aria-invalid={invalid || undefined}
            onChange={(e) => setDraft(e.target.value)}
          />
          {suffix && (
            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
              {suffix}
            </span>
          )}
        </div>
        <Button
          size="sm"
          disabled={!changed || invalid || pending}
          onClick={() => onSave(parsed, () => setDraft(null))}
        >
          {t("common.actions.save")}
        </Button>
        {own != null && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => onSave(null, () => setDraft(null))}
          >
            {t("companies.ai.budgetReset")}
          </Button>
        )}
      </div>
    </div>
  );
}
