import { useState } from 'react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { useSmsBalance, useSmsTopup } from '@/modules/sms-balance';
import { SmsTopupDialog } from './CustomerSmsSummary';
import { SmsBalanceLedger } from './SmsBalancePanel';

/**
 * «To'ldirish» va «Tarix» — SHU JOYDA ochiladi (oyna va yon panel). Rejected
 * (2026-12-06, egasi): havola «Obuna» tabiga olib ketardi — «hamma narsa
 * chalkash». To'ldirish oynasi va tarix jadvali «Obuna» dagilarning o'zi.
 * Click'dan qaytish baribir «Obuna» ga (`smsPaid=1`) — to'lov natijasi o'sha yerda.
 */
export function SmsBalanceActions({
  history = true,
  primaryLabel,
}: {
  history?: boolean;
  /** Asosiy (yashil) tugma sifatida — masalan bo'sh sahifadagi qadamda. */
  primaryLabel?: string;
}) {
  const { t } = useTranslation();
  const { data } = useSmsBalance(true);
  const topup = useSmsTopup();
  const [payOpen, setPayOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  if (!data) return null;
  return (
    <div className="flex shrink-0 items-center gap-2">
      {history ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setHistoryOpen(true)}>
          {t('customerMessages.balance.history')}
        </Button>
      ) : null}
      {/* Onlayn to'ldirish yoqilmagan bo'lsa ham tugma bor: yon panel «Cleanet
          bilan bog'laning» deydi — rahbar jim qolgan joyda yo'l qidirmasin. */}
      <Button
        type="button"
        variant={primaryLabel ? 'default' : 'outline'}
        size={primaryLabel ? 'default' : 'sm'}
        onClick={() => (data.topupAvailable ? setPayOpen(true) : setHistoryOpen(true))}
      >
        {primaryLabel ?? t('smsCampaigns.hub.status.topup')}
      </Button>

      {data.topupAvailable ? (
        <SmsTopupDialog
          open={payOpen}
          onOpenChange={setPayOpen}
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
      ) : null}

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-lg">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>{t('customerMessages.balance.historyTitle')}</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 p-5">
            {!data.topupAvailable ? <InfoCallout tone="info">{t('smsBalance.topupOff')}</InfoCallout> : null}
            <SmsBalanceLedger data={data} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
