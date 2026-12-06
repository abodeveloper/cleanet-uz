import { Wallet } from "lucide-react";
import { SectionHeader } from "@/components/common";
import { SmsBalanceLedger } from "./SmsBalancePanel";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { formatMoney } from "@/lib/number-format";
import { useSmsBillingVisible } from "./useSmsBillingVisible";

function MonthCell({ label, value, hint }: { label: string; value: string; hint?: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm tabular-nums">
        {value}
        {hint ? <span className="text-xs text-muted-foreground"> {hint}</span> : null}
      </p>
    </div>
  );
}

/**
 * «SMS → Hisob» dagi harakatlar: tepada shu oy SMS'ga balansdan ketgan pul
 * (buyurtma SMS'lari va xabarnoma alohida), pastda tarix — bitta yuborish,
 * bitta qator (`ledgerRows`). SMS pulining tarixi faqat shu yerda.
 */
export function SmsBalanceHistoryCard() {
  const { t } = useTranslation();
  const data = useSmsBillingVisible();
  if (!data) return null;
  const service = data.serviceThisMonth?.spent ?? 0;
  const promo = data.promoThisMonth;
  const promoSum = (promo?.spent ?? 0) + (promo?.held ?? 0);
  return (
    <Card>
      <SectionHeader
        icon={Wallet}
        title={t("smsSection.account.historyTitle")}
        description={t("smsSection.account.historyHint")}
      />
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3 rounded-xl bg-muted/50 px-4 py-3">
          <div>
            <p className="text-xs text-muted-foreground">{t("smsBalance.month.total")}</p>
            <p className="text-lg font-bold tabular-nums">{formatMoney(service + promoSum)}</p>
          </div>
          <MonthCell
            label={t("smsBalance.month.service")}
            value={formatMoney(service)}
            hint={service === 0 && data.billing !== "at_cost" ? `(${t("smsBalance.month.free")})` : null}
          />
          {promo ? (
            <MonthCell
              label={t("smsBalance.month.promo")}
              value={formatMoney(promo.spent)}
              hint={promo.held > 0 ? `· ${t("smsBalance.month.held", { sum: formatMoney(promo.held) })}` : null}
            />
          ) : null}
        </div>
        <SmsBalanceLedger data={data} summary={false} />
      </CardContent>
    </Card>
  );
}
