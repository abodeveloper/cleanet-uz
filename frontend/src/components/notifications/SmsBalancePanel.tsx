import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney } from '@/lib/number-format';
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
      {/* Balansdan to'langan xizmat SMS'lari tarixga alohida yozilmaydi — oy yig'indisi. */}
      {data.serviceThisMonth?.count ? (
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
