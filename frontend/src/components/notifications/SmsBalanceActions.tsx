import { useState } from 'react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { useSmsBalance, useSmsTopup } from '@/modules/sms-balance';
import { SmsTopupDialog } from './CustomerSmsSummary';

/**
 * «To'ldirish» — SHU JOYDA ochiladi. Rejected (2026-12-06, egasi): havola
 * «Obuna» tabiga olib ketardi — «hamma narsa chalkash». Click'dan keyin rahbar
 * shu sahifaga qaytadi (`topupBackHere`). Tarix bu yerda yo'q — u faqat
 * «To'lovlar» da (egasi 2026-12-06: bir fakt — bitta uy); yon panel faqat
 * onlayn to'ldirish yopiq bo'lganda «Cleanet bilan bog'laning» deydi.
 */
export function SmsBalanceActions({
  primaryLabel,
}: {
  /** Asosiy (yashil) tugma sifatida — masalan bo'sh sahifadagi qadamda. */
  primaryLabel?: string;
}) {
  const { t } = useTranslation();
  const { data } = useSmsBalance(true);
  const topup = useSmsTopup();
  const [payOpen, setPayOpen] = useState(false);
  const [offOpen, setOffOpen] = useState(false);
  if (!data) return null;
  return (
    <div className="flex shrink-0 items-center gap-2">
      {/* Onlayn to'ldirish yoqilmagan bo'lsa ham tugma bor: yon panel «Cleanet
          bilan bog'laning» deydi — rahbar jim qolgan joyda yo'l qidirmasin. */}
      <Button
        type="button"
        variant={primaryLabel ? 'default' : 'outline'}
        size={primaryLabel ? 'default' : 'sm'}
        onClick={() => (data.topupAvailable ? setPayOpen(true) : setOffOpen(true))}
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

      <Sheet open={offOpen} onOpenChange={setOffOpen}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-card p-0 text-foreground sm:max-w-lg">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>{t('customerMessages.topup.title')}</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 p-5">
            <InfoCallout tone="info">{t('smsBalance.topupOff')}</InfoCallout>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
