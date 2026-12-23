import { Wallet } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { SmsBalanceCard, SmsMonthSpendCard } from '@/components/notifications/SmsAccountCards';
import { SmsBalanceHistoryCard } from '@/components/notifications/SmsBalanceHistoryCard';
import { freshUnconfirmed } from '@/components/notifications/sms-verdict';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { useCustomerSms } from '@/modules/notifications';
import { useSmsBalance, useSmsPaidReturn } from '@/modules/sms-balance';

const S = 'smsSection.account';

/**
 * «SMS → Hisob» — SMS pulining YAGONA uyi (owner 2026-12-06): qancha pul bor va
 * SMS ketyaptimi (`SmsBalanceCard`), shu oy nimaga ketdi (`SmsMonthSpendCard`),
 * harakatlar tarixi. Yettita teng karta o'rniga — 2026-12-23.
 *
 * Sovg'a balansdan ALOHIDA hisoblanmaydi (owner: «balans bitta bo'laversin,
 * boshida qancha taqdim etilganini bilsa bo'ldi») — u tarixda bitta qator.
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
  const waiting = b ? freshUnconfirmed(b.unconfirmed, balance.dataUpdatedAt) : 0;
  const failed = (sms.isError && !data) || (balance.isError && !b);

  return (
    <div className="space-y-4">
      <PageHeader title={t(`${S}.title`)} description={t(`${S}.subtitle`)} icon={Wallet} />
      {!data || !b ? (
        failed ? (
          <EmptyState
            title={t(`${S}.loadError`)}
            action={
              <Button
                onClick={() => {
                  void sms.refetch();
                  void balance.refetch();
                }}
              >
                {t('readiness.retry')}
              </Button>
            }
          />
        ) : (
          <LoadingState kind="data" />
        )
      ) : (
        <>
          {waiting > 0 ? (
            <InfoCallout tone="warning">{t(`${S}.unconfirmed`, { sum: formatMoney(waiting) })}</InfoCallout>
          ) : paid ? (
            <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout>
          ) : null}
          <div className="grid items-stretch gap-4 lg:grid-cols-2">
            <SmsBalanceCard data={data} balance={b} />
            <SmsMonthSpendCard data={data} balance={b} />
          </div>
          <SmsBalanceHistoryCard />
        </>
      )}
    </div>
  );
}
