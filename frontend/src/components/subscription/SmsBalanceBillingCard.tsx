import { useState } from "react";
import { Wallet } from "lucide-react";
import { InfoCallout, SectionHeader } from "@/components/common";
import { SmsBalanceLedger } from "@/components/notifications/SmsBalancePanel";
import { SmsTopupDialog } from "@/components/notifications/CustomerSmsSummary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { formatMoney } from "@/lib/number-format";
import { useSmsTopup } from "@/modules/sms-balance";
import { useSmsBillingVisible } from "./useSmsBillingVisible";

/**
 * «Sozlamalar → To'lovlar» — SMS pulining YAGONA uyi (egasi 2026-12-06,
 * «hammasi sochilib yotibdi» tahlilidan keyin; rejected: uy «Mijozlarga
 * xabarlar» da — 12-05 «pul sozlama oynasiga tiqilmasin»). Bu yerda: balans,
 * ikkala SMS narxi, shu oy sarfi va harakatlar tarixi. Boshqa sahifalarda —
 * bir xil qator (`SmsBalanceLine`) va joyida ochiladigan «To'ldirish».
 */

/** Tepadagi plitka: balans, ikkala narx va «To'ldirish» (oyna shu yerda). */
export function SmsBalanceTile() {
  const { t } = useTranslation();
  const data = useSmsBillingVisible();
  const topup = useSmsTopup();
  // Bildirishnoma «Balans kam» → `?topup=1` — oyna o'zi ochiladi.
  const [open, setOpen] = useState(
    () => new URLSearchParams(window.location.search).get("topup") === "1",
  );
  if (!data) return null;
  // Ikkala narx — «≈ N ta SMS» ikki sahifada ikki xil chiqib, xato deb o'qilardi.
  const prices =
    data.serviceSmsPrice && data.promoSmsPrice
      ? t("smsBalance.prices", {
          service: formatMoney(data.serviceSmsPrice),
          promo: formatMoney(data.promoSmsPrice),
        })
      : null;
  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-1 p-5">
        <p className="text-xs font-medium text-muted-foreground">{t("customerMessages.balance.title")}</p>
        <div className="flex items-center justify-between gap-3">
          <p className="text-2xl font-bold tracking-tight tabular-nums">{formatMoney(data.balance)}</p>
          {data.topupAvailable ? (
            <Button type="button" size="sm" onClick={() => setOpen(true)}>
              + {t("smsCampaigns.hub.status.topup")}
            </Button>
          ) : null}
        </div>
        {prices ? <p className="text-xs text-muted-foreground">{prices}</p> : null}
        {!data.topupAvailable ? (
          <p className="text-xs text-muted-foreground">{t("smsBalance.topupOff")}</p>
        ) : null}
      </CardContent>
      {data.topupAvailable && (
        <SmsTopupDialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v && new URLSearchParams(window.location.search).has("topup")) {
              const url = new URL(window.location.href);
              url.searchParams.delete("topup");
              window.history.replaceState(window.history.state, "", url.toString());
            }
          }}
          data={data}
          pending={topup.isPending}
          onPay={(amount) =>
            topup.mutate(amount, {
              onSuccess: (res) => {
                window.location.href = res.paymentUrl;
              },
            })
          }
        />
      )}
    </Card>
  );
}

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

/** Harakatlar tarixi — tepasida shu oy SMS'ga balansdan ketgan pul (faqat shu yerda). */
export function SmsBalanceHistoryCard({ paid }: { paid: boolean }) {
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
        title={t("customerMessages.balance.historyTitle")}
        description={t("smsBalance.historyHint")}
      />
      <CardContent className="space-y-4">
        {paid ? <InfoCallout tone="info">{t("smsBalance.paid")}</InfoCallout> : null}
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
