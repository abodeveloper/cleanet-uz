import { useState } from 'react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { useSmsBalance, useSmsTopup } from '@/modules/sms-balance';
import { SmsTopupDialog } from './CustomerSmsSummary';

/**
 * «To'ldirish» — SHU JOYDA ochiladi. Rejected (2026-12-06, egasi): havola
 * boshqa sahifaga olib ketardi — «hamma narsa chalkash». Click'dan keyin rahbar
 * shu sahifaga qaytadi (`topupBackHere`). Tarix bu yerda yo'q — u faqat
 * «SMS → Hisob» da (bir fakt — bitta uy); yon panel faqat onlayn to'ldirish
 * yopiq bo'lganda «Cleanet bilan bog'laning» deydi.
 */
export function SmsBalanceActions({
  primaryLabel,
  openFromLink = false,
}: {
  /** Asosiy (yashil) tugma sifatida — masalan bo'sh sahifadagi qadamda. */
  primaryLabel?: string;
  /** Bildirishnoma «Balans kam» → `?topup=1`: oyna o'zi ochiladi (faqat «Hisob»). */
  openFromLink?: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useSmsBalance(true);
  const topup = useSmsTopup();
  const [payOpen, setPayOpenState] = useState(
    () => openFromLink && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('topup') === '1',
  );
  const setPayOpen = (v: boolean) => {
    setPayOpenState(v);
    if (!v && new URLSearchParams(window.location.search).has('topup')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('topup');
      window.history.replaceState(window.history.state, '', url.toString());
    }
  };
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
