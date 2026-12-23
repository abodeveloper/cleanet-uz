import { History } from "lucide-react";
import { SectionHeader } from "@/components/common";
import { SmsBalanceLedger } from "./SmsBalancePanel";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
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
        icon={History}
        title={t("smsSection.account.historyTitle")}
        description={t("smsSection.account.historyHint")}
      />
      <CardContent className="space-y-4">
        <SmsBalanceLedger data={data} summary={false} campaignLinks />
      </CardContent>
    </Card>
  );
}
