import { useState } from "react";
import { Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { useSetCompanyAiControl } from "@/modules/companies";
import { usePlatformSettings } from "@/modules/platform-settings/hooks";

/**
 * Super admin: korxonada AI yordamchini yoqish/o'chirish va korxonaning
 * oylik AI hisobi. AI hozircha tarif ichida — o'chirgich keyinroq uni alohida
 * pullik qism qilish uchun. Hisob tugasa xodimlar to'xtaydi, rahbar
 * ishlayveradi (`ai-usage-rules.ts`).
 */
export function CompanyAiCard({
  id,
  enabled,
  monthlyUsd,
}: {
  id: string;
  enabled: boolean;
  /** Korxonaga alohida berilgan qiymat; `null` — platforma umumiy qiymati. */
  monthlyUsd: number | null;
}) {
  const { t } = useTranslation();
  const save = useSetCompanyAiControl(id);
  const { data: platform } = usePlatformSettings(true);
  const [draft, setDraft] = useState<string | null>(null);

  const platformUsd = platform?.aiMonthlyCompanyUsd ?? null;
  const value = draft ?? (monthlyUsd != null ? String(monthlyUsd) : "");
  const parsed = value.trim() === "" ? null : Number(value.replace(",", "."));
  const invalid = parsed != null && (!Number.isFinite(parsed) || parsed < 0);
  const changed = draft != null && parsed !== monthlyUsd;

  const usdText = (n: number) =>
    n > 0 ? `$${n.toFixed(2)}` : t("companies.ai.unlimited");

  const current =
    monthlyUsd != null
      ? usdText(monthlyUsd)
      : platformUsd != null
        ? `${usdText(platformUsd)} · ${t("companies.ai.budgetCommon")}`
        : t("companies.ai.budgetCommon");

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

        <div className="flex flex-col gap-3 border-t border-border/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Wallet className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {t("companies.ai.budgetTitle")}: {current}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("companies.ai.budgetHint")}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="relative w-28">
              <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
                $
              </span>
              <Input
                inputMode="decimal"
                className="pl-6"
                value={value}
                placeholder={platformUsd != null ? String(platformUsd) : ""}
                aria-label={t("companies.ai.budgetTitle")}
                aria-invalid={invalid || undefined}
                onChange={(e) => setDraft(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              disabled={!changed || invalid || save.isPending}
              onClick={() =>
                save.mutate(
                  { aiMonthlyUsd: parsed },
                  { onSuccess: () => setDraft(null) },
                )
              }
            >
              {t("common.actions.save")}
            </Button>
            {monthlyUsd != null && (
              <Button
                size="sm"
                variant="ghost"
                disabled={save.isPending}
                onClick={() =>
                  save.mutate(
                    { aiMonthlyUsd: null },
                    { onSuccess: () => setDraft(null) },
                  )
                }
              >
                {t("companies.ai.budgetReset")}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
