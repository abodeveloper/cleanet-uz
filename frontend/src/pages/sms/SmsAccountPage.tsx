import { Link } from 'react-router-dom';
import { Gift, MessageSquare, Send, Wallet } from 'lucide-react';
import { InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { SmsVerdict } from '@/components/notifications/CustomerSmsSummary';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { SmsBalanceHistoryCard, SmsMonthTiles } from '@/components/notifications/SmsBalanceHistoryCard';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { useCustomerSms, type CustomerSmsOverview } from '@/modules/notifications';
import { useSmsBalance, useSmsPaidReturn, type SmsBalanceOverview } from '@/modules/sms-balance';
import { StatusTile } from '@/components/common';

const S = 'smsSection.account';

/**
 * «SMS → Hisob» — SMS pulining YAGONA uyi (owner 2026-12-06): qancha pul bor,
 * tarifdagi tekin SMS'dan qancha qoldi, bitta SMS necha pul, pul nimaga ketdi.
 * Xulosa tepada (`SmsVerdict`),
 * raqamlar uch kartada, pastda harakatlar.
 *
 * Sovg'a balansdan ALOHIDA hisoblanmaydi (owner: «balans bitta bo'laversin,
 * boshida qancha taqdim etilganini bilsa bo'ldi») — balans ostida bitta gap.
 * «≈ N ta xabarnoma» bu yerda yo'q: u buyurtma SMS'lari zaxirasiga bog'liq va
 * faqat «Xabarnomalar» da (jo'natish formasi bilan bir xil hisob).
 */
export function SmsAccountPage() {
  const { t } = useTranslation();
  const sms = useCustomerSms(true);
  const balance = useSmsBalance(true);
  const paid = useSmsPaidReturn();
  const data = sms.data;
  const b = balance.data;
  const blocked = data?.off === 'platform' || data?.off === 'not_allowed';

  return (
    <div className="space-y-4">
      {/* «To'ldirish» sarlavhada emas — balans kartasida, o'zi tegishli joyda. */}
      <PageHeader title={t('smsSection.account.title')} description={t('smsSection.account.subtitle')} icon={Wallet} />
      {!data || !b ? (
        <LoadingState kind="data" />
      ) : (
        <>
          {/* SMS o'chiq bo'lsa gap «yoqsangiz» deydi — o'chirgich «Avtomatik xabarlar» da,
              shuning uchun shu yerda unga havola (xabarnoma bundan qat'i nazar ishlaydi). */}
          <SmsVerdict
            data={data}
            balance={b}
            on={data.enabled && !blocked}
            noTopup
            action={
              data.enabled && !blocked ? null : (
                <Button asChild variant="outline" size="sm">
                  <Link to="/sms/auto">{t('nav.smsAuto')}</Link>
                </Button>
              )
            }
          />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <BalanceTile b={b} />
            <FreeTile data={data} />
            {/* Narxlar ALOHIDA (owner 2026-12-06): bitta kartada ikkinchisi izohga
                tushib, ko'rinmay qolardi. */}
            <StatusTile
              icon={MessageSquare}
              label={t(`${S}.prices.service`)}
              value={b.serviceSmsPrice ? `≈ ${formatMoney(b.serviceSmsPrice)}` : '—'}
              // Tekin SMS'siz (tannarx) korxonada buyurtma SMS'i ham faqat balansdan.
              hint={t(data.billing === 'at_cost' ? `${S}.prices.promoHint` : `${S}.prices.serviceHint`)}
            />
            <StatusTile
              icon={Send}
              label={t(`${S}.prices.promo`)}
              value={b.promoSmsPrice ? `≈ ${formatMoney(b.promoSmsPrice)}` : '—'}
              hint={t(`${S}.prices.promoHint`)}
            />
          </div>
          {paid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}
          <SmsMonthTiles />
          <SmsBalanceHistoryCard />
        </>
      )}
    </div>
  );
}

/**
 * Uch karta — «Xabarnomalar» dagi tasdiqlangan karta (`StatusTile`) va uning
 * qoidalari (owner 2026-12-06): teng kenglik, qiymat hammasida bir o'lchamda,
 * izoh BITTA qator, amal — o'ng tepadagi kichik tugma, rang faqat ma'noli.
 * Rejected (o'sha kun, «kartalar rasvo»): har kartaning o'z tuzilishi — katta
 * yashil tugma, chiziq, jadval, ikki-uch qatorli izohlar.
 */
function BalanceTile({ b }: { b: SmsBalanceOverview }) {
  const { t } = useTranslation();
  const gift = b.gift ?? 0;
  return (
    <StatusTile
      icon={Wallet}
      label={t(`${S}.balance`)}
      value={formatMoney(b.balance)}
      hint={gift > 0 ? t(`${S}.gift`, { sum: formatMoney(gift) }) : null}
      // Onlayn to'ldirish yopiq bo'lsa ham tugma bor — oynasi «Cleanet bilan
      // bog'laning» deydi (alohida izoh qatori takror edi).
      action={<SmsBalanceActions openFromLink />}
    />
  );
}

/** Tarifdagi tekin SMS (buyurtma SMS'lari uchun) — `SmsMonthCard` bilan bir xil hisob. */
function FreeTile({ data }: { data: CustomerSmsOverview }) {
  const { t } = useTranslation();
  const atCost = data.billing === 'at_cost';
  const limit = atCost ? 0 : data.limit;
  const left = Math.max(0, limit - data.used);
  return (
    <StatusTile
      icon={Gift}
      label={t(`${S}.free.title`)}
      value={atCost ? '—' : limit > 0 ? formatNumber(left) : t(`${S}.free.unlimited`)}
      hint={
        atCost
          ? t(`${S}.free.atCost`)
          : limit > 0
            ? t(`${S}.free.left`, { limit: formatNumber(limit) })
            : t(`${S}.free.unlimitedHint`)
      }
    />
  );
}

