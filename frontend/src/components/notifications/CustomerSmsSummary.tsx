import { useState } from 'react';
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
import { InfoCallout } from '@/components/common';
import type { CustomerSmsOverview } from '@/modules/notifications';
import type { SmsBalanceOverview } from '@/modules/sms-balance';
import { SmsBalanceSummary } from './SmsBalancePanel';

const M = 'customerMessages';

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
  onTopup,
}: {
  data: CustomerSmsOverview;
  balance: SmsBalanceOverview | undefined;
  on: boolean;
  action: React.ReactNode;
  onTopup: () => void;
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
              <Button type="button" size="sm" className="mt-1" onClick={onTopup}>
                <Wallet className="size-4" />
                {t(`${M}.balance.topup`)}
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

/** «SMS balansi»: qoldiq, nechta SMS'ga yetadi, 1 SMS narxi, to'ldirish va tarix. */
export function SmsBalanceCard({
  data,
  atCost,
  onTopup,
}: {
  data: SmsBalanceOverview;
  atCost: boolean;
  onTopup: () => void;
}) {
  const { t } = useTranslation();
  const [history, setHistory] = useState(false);
  const paid = new URLSearchParams(window.location.search).get('paid') === '1';
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <p className="font-semibold">{t(`${M}.balance.title`)}</p>
        {paid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}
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
            <Button type="button" onClick={onTopup}>
              <Wallet className="size-4" />
              {t(`${M}.balance.topup`)}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">{t('smsBalance.topupOff')}</p>
          )}
          <Button type="button" variant="ghost" onClick={() => setHistory(true)}>
            {t(`${M}.balance.history`)}
          </Button>
        </div>
      </CardContent>
      <Dialog open={history} onOpenChange={setHistory}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t(`${M}.balance.historyTitle`)}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <SmsBalanceSummary data={data} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const PRESETS = [100_000, 200_000, 500_000];

/** To'ldirish oynasi: tayyor summalar, nechta SMS'ga yetishi, Click tugmasi. */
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
  const value = Math.floor(Number(amount.replace(/\s/g, '')) || 0);
  const tooSmall = value < data.topupMin;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`${M}.topup.title`)}</DialogTitle>
          <DialogDescription>
            {t(`${M}.topup.now`, { balance: formatMoney(data.balance) })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">{t(`${M}.topup.how`)}</p>
            <div className="grid grid-cols-3 gap-2">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={value === p}
                  onClick={() => setAmount(String(p))}
                  className={cn(
                    'rounded-xl px-2 py-3 text-sm font-semibold tabular-nums ring-1 transition',
                    value === p
                      ? 'bg-primary/[0.07] ring-2 ring-primary'
                      : 'ring-border hover:bg-muted/60',
                  )}
                >
                  {formatNumber(p)}
                </button>
              ))}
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
          {tooSmall ? (
            <p className="text-sm text-destructive">
              {t('smsBalance.minHint', { min: formatNumber(data.topupMin) })}
            </p>
          ) : null}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={tooSmall || pending}
            onClick={() => onPay(value)}
          >
            {t(`${M}.topup.pay`, { sum: formatMoney(value) })}
          </Button>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
