import { CalendarDays, MessageSquare, Send, Wallet } from "lucide-react";
import { SectionHeader, StatusTile } from "@/components/common";
import { SmsBalanceLedger } from "./SmsBalancePanel";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { formatMoney } from "@/lib/number-format";
import { useSmsBillingVisible } from "./useSmsBillingVisible";


/**
 * «SMS → Hisob» dagi harakatlar tarixi — bitta yuborish, bitta qator
 * (`ledgerRows`). SMS pulining tarixi faqat shu yerda.
 */
export function SmsBalanceHistoryCard() {
  const { t } = useTranslation();
  const data = useSmsBillingVisible();
  if (!data) return null;
  return (
    <Card>
      <SectionHeader
        icon={Wallet}
        title={t("smsSection.account.historyTitle")}
        description={t("smsSection.account.historyHint")}
      />
      <CardContent className="space-y-4">
        <SmsBalanceLedger data={data} summary={false} campaignLinks />
      </CardContent>
    </Card>
  );
}

/**
 * Shu oy SMS'ga balansdan ketgan pul — `StatusTile` uchligi (owner 2026-12-06:
 * avvalgi kulrang quti «chiroyli emas»): jami, buyurtma SMS'lari, xabarnomalar.
 * Xabarnoma — «Xabarnomalar» sahifasidagi bilan bir qoida (`promoThisMonth`).
 */
export function SmsMonthTiles() {
  const { t } = useTranslation();
  const data = useSmsBillingVisible();
  if (!data) return null;
  const service = data.serviceThisMonth?.spent ?? 0;
  const promo = data.promoThisMonth ?? { spent: 0, held: 0 };
  const total = service + promo.spent + promo.held;
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-sm font-semibold">{t("smsSection.account.month.title")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
      <StatusTile
        icon={CalendarDays}
        label={t("smsSection.account.month.total")}
        value={formatMoney(total)}
        hint={t("smsSection.account.month.totalHint")}
      />
      <StatusTile
        icon={MessageSquare}
        label={t("smsSection.account.month.service")}
        value={formatMoney(service)}
        hint={
          service === 0 && data.billing !== "at_cost"
            ? t("smsSection.account.month.serviceFree")
            : t("smsSection.account.month.serviceHint", { count: data.serviceThisMonth?.count ?? 0 })
        }
      />
      <StatusTile
        icon={Send}
        label={t("smsSection.account.month.promo")}
        value={formatMoney(promo.spent)}
        hint={
          promo.held > 0
            ? t("smsBalance.month.held", { sum: formatMoney(promo.held) })
            : t("smsSection.account.month.promoHint")
        }
      />
      </div>
    </section>
  );
}
