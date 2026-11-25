import { MessageSquareText, Send } from "lucide-react";
import { InfoCallout, SectionHeader } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { useCompanySms, useSetCompanySmsControl } from "@/modules/companies";
import { LimitTile } from "./CompanyAiCard";

/**
 * Super admin: korxonaga SMS ruxsati (o'chirgich sarlavhada) va alohida
 * oylik chegara (qismlar). Bo'sh — platformaning umumiy chegarasi,
 * 0 — cheklanmagan. Korxonaning o'z holati va shu oy sarfi ham shu yerda.
 * `CompanyAiCard` naqshi — `LimitTile` umumiy.
 */
export function CompanySmsCard({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data } = useCompanySms(id);
  const save = useSetCompanySmsControl(id);
  if (!data) return null;
  const allowed = data.allowed;

  const status =
    data.off === "platform"
      ? t("companies.sms.statusPlatformOff")
      : !allowed
        ? t("companies.sms.statusNotAllowed")
        : data.enabled
          ? t("companies.sms.statusOn")
          : t("companies.sms.statusCompanyOff");

  return (
    <Card>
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
        <div className={cn("grid gap-4 md:grid-cols-2", !allowed && "opacity-60")}>
          <section className="flex flex-col gap-3 rounded-xl border border-border/70 p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
                <Send className="size-4" />
              </span>
              <h3 className="text-sm font-semibold">{t("companies.sms.usageTitle")}</h3>
            </div>
            <p className="text-2xl font-semibold tabular-nums tracking-tight">
              {data.limit > 0
                ? t("companies.sms.usageOf", { used: String(data.used), limit: String(data.limit) })
                : t("companies.sms.usageUnlimited", { used: String(data.used) })}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">{status}</p>
            {data.notSent > 0 && (
              <p className="text-xs text-muted-foreground">
                {t("companies.sms.notSent", { count: String(data.notSent) })}
              </p>
            )}
          </section>
          <LimitTile
            icon={MessageSquareText}
            title={t("companies.sms.limitTitle")}
            hint={t("companies.sms.limitHint")}
            own={data.ownLimit}
            common={data.platformLimit}
            format={(n) => t("companies.sms.limitValue", { count: String(n) })}
            suffix={t("companies.sms.limitUnit")}
            pending={save.isPending}
            onSave={(value, done) => save.mutate({ smsMonthlyLimit: value }, { onSuccess: done })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
