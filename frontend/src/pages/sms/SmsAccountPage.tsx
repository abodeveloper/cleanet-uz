import { Link } from 'react-router-dom';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { SmsVerdict } from '@/components/notifications/CustomerSmsSummary';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { SmsBalanceHistoryCard } from '@/components/notifications/SmsBalanceHistoryCard';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { useCustomerSms, type CustomerSmsOverview } from '@/modules/notifications';
import { useSmsBalance, useSmsPaidReturn, type SmsBalanceOverview } from '@/modules/sms-balance';
import { SmsSectionHeader } from './SmsSectionHeader';

const S = 'smsSection.account';

/**
 * «SMS → Hisob» — SMS pulining YAGONA uyi (owner 2026-12-06): qancha pul bor,
 * tarifdagi tekin SMS'dan qancha qoldi, bitta SMS necha pul, pul nimaga ketdi.
 * Xulosa tepada (`SmsVerdict` — «Avtomatik SMS» dagi bilan bir xil gap),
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
      <SmsSectionHeader action={<SmsBalanceActions primaryLabel={`+ ${t('smsCampaigns.hub.status.topup')}`} openFromLink />} />
      {!data || !b ? (
        <LoadingState kind="data" />
      ) : (
        <>
          {/* SMS o'chiq bo'lsa gap «yoqsangiz» deydi — o'chirgich «Avtomatik SMS» da,
              shuning uchun shu yerda unga havola (xabarnoma bundan qat'i nazar ishlaydi). */}
          <SmsVerdict
            data={data}
            balance={b}
            on={data.enabled && !blocked}
            noTopup
            action={
              data.enabled && !blocked ? null : (
                <Button asChild variant="outline" size="sm">
                  <Link to="/sms/auto">{t('smsSection.tabs.auto')}</Link>
                </Button>
              )
            }
          />
          <div className="grid gap-3 md:grid-cols-3">
            <BalanceTile b={b} />
            <FreeTile data={data} />
            <PricesTile b={b} />
          </div>
          {paid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}
          <SmsBalanceHistoryCard />
        </>
      )}
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col gap-1 p-4 sm:p-5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {children}
      </CardContent>
    </Card>
  );
}

function BalanceTile({ b }: { b: SmsBalanceOverview }) {
  const { t } = useTranslation();
  const gift = b.gift ?? 0;
  return (
    <Tile label={t(`${S}.balance`)}>
      <p className="text-2xl font-bold tracking-tight tabular-nums">{formatMoney(b.balance)}</p>
      {gift > 0 ? <p className="text-xs text-muted-foreground">{t(`${S}.gift`, { sum: formatMoney(gift) })}</p> : null}
      {!b.topupAvailable ? <p className="text-xs text-muted-foreground">{t('smsBalance.topupOff')}</p> : null}
    </Tile>
  );
}

/** Tarifdagi tekin SMS (buyurtma SMS'lari uchun) — `SmsMonthCard` bilan bir xil hisob. */
function FreeTile({ data }: { data: CustomerSmsOverview }) {
  const { t } = useTranslation();
  const atCost = data.billing === 'at_cost';
  const limit = atCost ? 0 : data.limit;
  const left = Math.max(0, limit - data.used);
  const pct = limit > 0 ? Math.min(100, Math.round((data.used / limit) * 100)) : 0;
  return (
    <Tile label={t(`${S}.free.title`)}>
      {atCost ? (
        <>
          <p className="text-2xl font-bold tracking-tight">—</p>
          <p className="text-xs text-muted-foreground">{t(`${S}.free.atCost`)}</p>
        </>
      ) : limit > 0 ? (
        <>
          <p className="tabular-nums">
            <span className="text-2xl font-bold tracking-tight">{formatNumber(left)}</span>{' '}
            <span className="text-sm text-muted-foreground">{t(`${S}.free.left`, { limit: formatNumber(limit) })}</span>
          </p>
          <div className="my-1 h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn('h-full rounded-full', pct >= 80 ? 'bg-amber-500' : 'bg-primary')} style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">{t(`${S}.free.only`, { limit: formatNumber(limit) })}</p>
        </>
      ) : (
        <>
          <p className="text-2xl font-bold tracking-tight">{t(`${S}.free.unlimited`)}</p>
          <p className="text-xs text-muted-foreground">{t(`${S}.free.unlimitedHint`)}</p>
        </>
      )}
    </Tile>
  );
}

function PricesTile({ b }: { b: SmsBalanceOverview }) {
  const { t } = useTranslation();
  const rows = [
    [t(`${S}.prices.service`), b.serviceSmsPrice],
    [t(`${S}.prices.promo`), b.promoSmsPrice],
  ] as const;
  return (
    <Tile label={t(`${S}.prices.title`)}>
      <dl className="divide-y divide-border/60 text-sm">
        {rows.map(([label, price]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-1.5">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{price ? `≈ ${formatMoney(price)}` : '—'}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">{t(`${S}.prices.note`)}</p>
    </Tile>
  );
}
