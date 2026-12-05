import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { InfoCallout, SectionHeader } from "@/components/common";
import { SmsBalanceLedger } from "@/components/notifications/SmsBalancePanel";
import { SmsTopupDialog } from "@/components/notifications/CustomerSmsSummary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { useCustomerSms } from "@/modules/notifications";
import { useSmsBalance, useSmsTopup } from "@/modules/sms-balance";

/** URL bayrog'ini bir marta o'qib, darhol o'chiradi (yangilashda takrorlanmasin). */
function useOnceFlag(name: string): boolean {
  const [on] = useState(() => new URLSearchParams(window.location.search).get(name) === "1");
  useEffect(() => {
    if (!on) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(name);
    window.history.replaceState(null, "", url.toString());
  }, [on, name]);
  return on;
}

/**
 * Rahbar: SMS balansi «Sozlamalar → Obuna» da — obuna to'lovlari yonida
 * (2026-12-05, egasi: to'lov va tarix bir joyda, sozlamalar sahifasida emas).
 * «Mijozlarga xabarlar» dan «Balansni to'ldirish» shu yerga `?topup=1` bilan
 * keladi — oyna o'zi ochiladi. Click'dan qaytish — `?smsPaid=1`.
 */
export function SmsBalanceBillingCard() {
  const { t } = useTranslation();
  const sms = useCustomerSms(true);
  const { data } = useSmsBalance(true);
  const topup = useSmsTopup();
  const autoOpen = useOnceFlag("topup");
  const paid = useOnceFlag("smsPaid");
  const [open, setOpen] = useState(autoOpen);
  if (!data || !sms.data) return null;
  // SMS'i yo'q korxonaga bo'lim kerak emas — balansi bo'lsa baribir ko'rinadi.
  if (sms.data.off === "not_allowed" && data.balance <= 0 && data.history.length === 0) return null;
  return (
    <Card>
      <SectionHeader
        icon={Wallet}
        title={t("customerMessages.balance.title")}
        description={t("smsBalance.ownerHint")}
        action={
          data.topupAvailable ? (
            <Button type="button" onClick={() => setOpen(true)}>
              {t("customerMessages.balance.topup")}
            </Button>
          ) : undefined
        }
      />
      <CardContent className="space-y-4">
        {paid ? <InfoCallout tone="info">{t("smsBalance.paid")}</InfoCallout> : null}
        {!data.topupAvailable ? (
          <InfoCallout tone="info">{t("smsBalance.topupOff")}</InfoCallout>
        ) : null}
        <SmsBalanceLedger data={data} />
      </CardContent>
      {data.topupAvailable && (
        <SmsTopupDialog
          open={open}
          onOpenChange={setOpen}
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
