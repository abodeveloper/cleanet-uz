import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, MessageSquareOff, Wallet } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CustomerSmsOverview } from '@/modules/notifications';
import type { SmsBalanceOverview } from '@/modules/sms-balance';
import { ClickLogo, PaymeLogo } from '@/components/subscription/payment-method-logos';
import {
  SubscriptionPayMethodPicker,
  type SubscriptionPayMethodId,
} from '@/components/subscription/SubscriptionPayMethodPicker';

const M = 'customerMessages';
/** Pul va tarix — «Sozlamalar → Obuna» (to'lovlar bir joyda). */
const BILLING_URL = '/settings?tab=subscription';
const TOPUP_URL = '/settings?tab=subscription&topup=1';

/** Balans necha SMS'ga yetadi (taxminan, butun). */
function smsCount(balance: number, price: number | undefined): number {
  return price && price > 0 ? Math.max(0, Math.floor(balance / price)) : 0;
}

type Tone = 'ok' | 'warn' | 'danger' | 'muted';

/**
 * Sahifa tepasidagi XULOSA — rahbar birinchi o'qiydigan gap («verdict
 * first»): SMS ishlayaptimi, tekin SMS'dan qancha qoldi, balans nechta SMS'ga
 * yetadi. Raqamlar pastdagi kartalarda — isbot sifatida.
 */
export function SmsVerdict({
  data,
  balance,
  on,
  action,
}: {
  data: CustomerSmsOverview;
  balance: SmsBalanceOverview | undefined;
  on: boolean;
  action: React.ReactNode;
}) {
  const { t } = useTranslation();
  const used = data.used;
  const limit = data.limit;
  const money = balance?.balance ?? data.balance ?? 0;
  const count = smsCount(money, balance?.serviceSmsPrice);
  const atCost = data.billing === 'at_cost';
  const quotaUsed = !atCost && limit > 0 && used >= limit;

  let key: string;
  let tone: Tone;
  let topup = false;
  if (data.off === 'platform') [key, tone] = ['blockedPlatform', 'muted'];
  else if (data.off === 'not_allowed') [key, tone] = ['blockedNotAllowed', 'muted'];
  else if (!on) [key, tone] = ['off', 'muted'];
  else if (!data.platformReady) [key, tone] = ['notReady', 'warn'];
  else if ((atCost || quotaUsed) && (money <= 0 || (data.noBalance ?? 0) > 0)) {
    [key, tone, topup] = ['empty', 'danger', true];
  } else if (atCost) [key, tone, topup] = ['atCost', 'ok', true];
  else if (quotaUsed) [key, tone, topup] = ['fromBalance', 'warn', true];
  else if (limit > 0) [key, tone] = ['quota', 'ok'];
  else [key, tone] = ['unlimited', 'ok'];

  const Icon =
    tone === 'ok' ? CheckCircle2 : tone === 'muted' ? MessageSquareOff : AlertTriangle;
  const vars = {
    used: formatNumber(used),
    limit: formatNumber(limit),
    left: formatNumber(Math.max(0, limit - used)),
    balance: formatMoney(money),
    count: formatNumber(count),
  };

  return (
    <Card>
      <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="flex min-w-0 flex-[1_1_22rem] items-start gap-3.5">
          <span
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl',
              tone === 'ok' && 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
              tone === 'warn' && 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
              tone === 'danger' && 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400',
              tone === 'muted' && 'bg-muted text-muted-foreground',
            )}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1.5">
            <p className="text-lg font-bold leading-snug">{t(`${M}.verdict.${key}.title`)}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t(`${M}.verdict.${key}.text`, vars)}
            </p>
            {topup && balance?.topupAvailable ? (
              <Button size="sm" className="mt-1" asChild>
                <Link to={TOPUP_URL}>
                  <Wallet className="size-4" />
                  {t(`${M}.balance.topup`)}
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
        {action}
      </CardContent>
    </Card>
  );
}

const REASONS = ['opted_out', 'failed', 'no_balance', 'limit', 'not_configured'] as const;

/** «Bu oy»: tekin SMS o'lchagichi, kim hisobidan ketgani va «nega?» ro'yxati. */
export function SmsMonthCard({ data, className }: { data: CustomerSmsOverview; className?: string }) {
  const { t } = useTranslation();
  const [why, setWhy] = useState(false);
  const limit = data.billing === 'at_cost' ? 0 : data.limit;
  const pct = limit > 0 ? Math.min(100, Math.round((data.used / limit) * 100)) : 0;
  const paid = data.paidBy ?? { quota: 0, balance: 0, cleanet: 0 };
  // Tekin = jami − balansdan − Cleanet: «kim to'ladi» belgisidan (#128) oldingi
  // SMS'lar belgisiz, lekin ular ham tekin qismdan ketgan.
  const free = Math.max(0, data.used - paid.balance - paid.cleanet);
  const reasons = REASONS.map((r) => [r, data.notSentBy?.[r] ?? 0] as const).filter(
    ([, n]) => n > 0,
  );
  return (
    <Card className={className}>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <p className="font-semibold">{t(`${M}.month.title`)}</p>
        <p className="tabular-nums">
          <span className="text-3xl font-bold tracking-tight">{formatNumber(data.used)}</span>{' '}
          <span className="text-muted-foreground">
            {limit > 0
              ? t(`${M}.month.ofFree`, { limit: formatNumber(limit) })
              : t(`${M}.month.sms`)}
          </span>
        </p>
        {limit > 0 && (
          <div
            className="h-2.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div
              className={cn('h-full rounded-full', pct >= 80 ? 'bg-amber-500' : 'bg-primary')}
              style={{ width: `${Math.max(pct, data.used > 0 ? 2 : 0)}%` }}
            />
          </div>
        )}
        <dl className="space-y-2 text-sm">
          {limit > 0 && (
            <Row label={t(`${M}.month.free`)} value={t(`${M}.count`, { count: free })} />
          )}
          <Row label={t(`${M}.month.balance`)} value={t(`${M}.count`, { count: paid.balance })} />
          {data.notSent > 0 && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-amber-700 dark:text-amber-400">{t(`${M}.month.notSent`)}</dt>
              <dd>
                <button
                  type="button"
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                  aria-expanded={why}
                  onClick={() => setWhy((v) => !v)}
                >
                  {t(`${M}.month.why`, { count: data.notSent })}
                </button>
              </dd>
            </div>
          )}
        </dl>
        {why && reasons.length > 0 && (
          <ul className="divide-y divide-border/60 rounded-lg ring-1 ring-border/60">
            {reasons.map(([r, n]) => (
              <li key={r} className="flex justify-between gap-3 px-3 py-2 text-sm">
                <span>{t(`${M}.reasons.${r}`)}</span>
                <span className="font-semibold tabular-nums">{t(`${M}.count`, { count: n })}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">{t(`${M}.month.longNote`)}</p>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * «SMS balansi» — qisqa: qoldiq, nechta SMS'ga yetishi, 1 SMS narxi. To'ldirish
 * va harakatlar tarixi «Sozlamalar → Obuna» da (2026-12-05, egasi: to'lov va
 * tarix sozlamalar sahifasiga tiqilmasin) — bu yerda havola.
 */
export function SmsBalanceCard({ data, atCost }: { data: SmsBalanceOverview; atCost: boolean }) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <p className="font-semibold">{t(`${M}.balance.title`)}</p>
        <div>
          <p className="text-3xl font-bold tracking-tight tabular-nums">{formatMoney(data.balance)}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(`${M}.balance.enough`, {
              count: formatNumber(smsCount(data.balance, data.serviceSmsPrice)),
            })}
          </p>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t(atCost ? `${M}.balance.explainAtCost` : `${M}.balance.explain`)}
        </p>
        <dl className="space-y-1.5 rounded-lg bg-muted/40 px-3.5 py-3 text-sm">
          <Row
            label={t(`${M}.balance.perSms`)}
            value={t(`${M}.approx`, { sum: formatMoney(data.serviceSmsPrice ?? 0) })}
          />
          <Row
            label={t(`${M}.balance.perPromo`)}
            value={t(`${M}.approx`, { sum: formatMoney(data.promoSmsPrice ?? 0) })}
          />
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          {data.topupAvailable ? (
            <Button asChild>
              <Link to={TOPUP_URL}>
                <Wallet className="size-4" />
                {t(`${M}.balance.topup`)}
              </Link>
            </Button>
          ) : null}
          <Button variant="ghost" asChild>
            <Link to={BILLING_URL}>{t(`${M}.balance.history`)}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

const PRESETS = [100_000, 200_000, 500_000];

/**
 * To'ldirish oynasi — obuna to'lovi bilan BIR XIL tartib (egasi 2026-12-05:
 * «hamma joyda bir xil yondashuv»): to'lov usuli (Click / Payme), summa
 * tanlovi, pastda «Summa» va «Click bilan to'lash». Matnlar ham obunaniki.
 */
export function SmsTopupDialog({
  open,
  onOpenChange,
  data,
  pending,
  onPay,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  data: SmsBalanceOverview;
  pending: boolean;
  onPay: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const presets = PRESETS.filter((p) => p >= data.topupMin);
  const [amount, setAmount] = useState(String(presets[1] ?? presets[0] ?? data.topupMin));
  const [method, setMethod] = useState<SubscriptionPayMethodId>('click');
  const value = Math.floor(Number(amount.replace(/\s/g, '')) || 0);
  const tooSmall = value < data.topupMin;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${M}.topup.title`)}</DialogTitle>
          <DialogDescription>
            {t(`${M}.topup.now`, { balance: formatMoney(data.balance) })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-6">
          <SubscriptionPayMethodPicker
            groupLabel={t('subscription.settings.payMethodTitle')}
            value={method}
            onChange={setMethod}
            methods={[
              {
                id: 'click',
                label: t('subscription.settings.payMethodClick'),
                logo: <ClickLogo />,
                available: true,
              },
              {
                id: 'payme',
                label: t('subscription.settings.payMethodPayme'),
                logo: <PaymeLogo />,
                available: false,
                soonLabel: t('subscription.settings.payMethodSoon'),
              },
            ]}
          />
          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">{t(`${M}.topup.how`)}</p>
            <div role="radiogroup" aria-label={t(`${M}.topup.how`)} className="flex flex-wrap gap-2">
              {presets.map((p) => {
                const active = value === p;
                return (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAmount(String(p))}
                    className={cn(
                      'min-w-24 rounded-lg border px-4 py-2.5 text-sm font-medium tabular-nums transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                    )}
                  >
                    {formatNumber(p)}
                  </button>
                );
              })}
            </div>
            <label htmlFor="sms-topup-amount" className="block pt-1 text-xs text-muted-foreground">
              {t(`${M}.topup.other`, { min: formatNumber(data.topupMin) })}
            </label>
            <Input
              id="sms-topup-amount"
              type="number"
              inputMode="numeric"
              min={data.topupMin}
              step={10000}
              className="tabular-nums"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {tooSmall ? (
              <p className="text-sm text-destructive">
                {t('smsBalance.minHint', { min: formatNumber(data.topupMin) })}
              </p>
            ) : null}
          </div>
          <dl className="space-y-1.5 rounded-lg bg-muted/40 px-3.5 py-3 text-sm">
            <Row
              label={t(`${M}.topup.approx`)}
              value={t(`${M}.topup.sms`, {
                count: formatNumber(smsCount(value, data.serviceSmsPrice)),
              })}
            />
            <Row
              label={t(`${M}.topup.orPromo`)}
              value={t(`${M}.count`, { count: smsCount(value, data.promoSmsPrice) })}
            />
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">{t(`${M}.topup.note`)}</p>
          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('subscription.settings.payAmount')}
              </p>
              <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                {formatMoney(tooSmall ? 0 : value)}
              </p>
            </div>
            <Button
              type="button"
              size="lg"
              className="w-full sm:w-auto sm:min-w-52"
              disabled={tooSmall || pending || method !== 'click'}
              onClick={() => onPay(value)}
            >
              {pending
                ? t('subscription.settings.payRedirecting')
                : t('subscription.settings.payWithClick')}
            </Button>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
