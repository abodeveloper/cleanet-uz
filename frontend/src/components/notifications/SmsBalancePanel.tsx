import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { InfoCallout } from '@/components/common';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { SmsBalanceOverview } from '@/modules/sms-balance';

/** Balans raqami va harakatlar ro'yxati — korxona va super admin ekrani BIR XIL. */
export function SmsBalanceSummary({ data }: { data: SmsBalanceOverview }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-muted-foreground">{t('smsBalance.balance')}</p>
        <p className="text-3xl font-bold tabular-nums">{formatMoney(data.balance)}</p>
      </div>
      {/* Tannarx rejimi: har xizmat SMS'i tarixga alohida yozilmaydi — oy yig'indisi. */}
      {data.billing === 'at_cost' && data.serviceThisMonth ? (
        <p className="text-sm text-muted-foreground">
          {t('smsBalance.serviceThisMonth', {
            count: data.serviceThisMonth.count,
            sum: formatMoney(data.serviceThisMonth.spent),
          })}
        </p>
      ) : null}
      <div>
        <p className="mb-2 text-sm font-semibold">{t('smsBalance.historyTitle')}</p>
        {data.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('smsBalance.empty')}</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-lg ring-1 ring-border/60">
            {data.history.map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">{t(`smsBalance.kinds.${h.kind}`)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatDateTime(h.at)}
                    {h.note ? ` · ${h.note}` : ''}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 font-semibold tabular-nums',
                    h.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
                  )}
                >
                  {h.amount > 0 ? '+' : '−'}
                  {formatMoney(Math.abs(h.amount))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Korxona: Click orqali to'ldirish (faqat platforma ochgan bo'lsa). */
export function SmsTopupForm({
  data,
  pending,
  onPay,
}: {
  data: SmsBalanceOverview;
  pending: boolean;
  onPay: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(String(data.topupMin));
  if (!data.topupAvailable) {
    return <InfoCallout tone="info">{t('smsBalance.topupOff')}</InfoCallout>;
  }
  const value = Math.floor(Number(amount.replace(/\s/g, '')) || 0);
  const tooSmall = value < data.topupMin;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{t('smsBalance.topupTitle')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="number"
          inputMode="numeric"
          min={data.topupMin}
          step={10000}
          className="w-48 tabular-nums"
          aria-label={t('smsBalance.amount')}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Button type="button" disabled={tooSmall || pending} onClick={() => onPay(value)}>
          {t('smsBalance.pay')}
        </Button>
      </div>
      <p className={cn('text-xs', tooSmall ? 'text-destructive' : 'text-muted-foreground')}>
        {t('smsBalance.minHint', { min: formatNumber(data.topupMin) })}
      </p>
    </div>
  );
}
