import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * Shu oy sarfi: katta son, foiz va chiziq, qolgani. Rang — 80% dan sariq,
 * tugaganda qizil (chegara tugasa SMS to'xtaydi). Chegarasizda faqat son.
 * Korxona «SMS» sahifasi va super admindagi korxona kartasi — BITTA ko'rinish.
 */
export function SmsUsageMeter({
  used,
  limit,
  notSent,
}: {
  used: number;
  /** 0 — cheklanmagan. */
  limit: number;
  notSent: number;
}) {
  const { t } = useTranslation();
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = limit > 0 && used >= limit ? 'danger' : pct >= 80 ? 'warning' : 'ok';
  const toneText =
    tone === 'danger'
      ? 'text-destructive'
      : tone === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-primary';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="tabular-nums">
          <span className="text-3xl font-bold tracking-tight">{used}</span>
          {limit > 0 && (
            <span className="text-lg font-medium text-muted-foreground"> / {limit}</span>
          )}
          <span className="ml-2 text-sm text-muted-foreground">
            {t('notificationSettings.customerSms.parts')}
          </span>
        </p>
        {limit > 0 ? (
          <span
            className={cn(
              'rounded-full bg-muted px-2.5 py-1 text-sm font-semibold tabular-nums',
              toneText,
            )}
          >
            {pct}%
          </span>
        ) : (
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            {t('notificationSettings.customerSms.noLimit')}
          </span>
        )}
      </div>
      {limit > 0 && (
        <div
          className="h-2.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width]',
              tone === 'danger'
                ? 'bg-destructive'
                : tone === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-primary',
            )}
            style={{ width: `${Math.max(pct, used > 0 ? 2 : 0)}%` }}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm tabular-nums">
        {limit > 0 ? (
          <span className="font-medium">
            {t('notificationSettings.customerSms.remaining', {
              count: Math.max(0, limit - used),
            })}
          </span>
        ) : (
          <span />
        )}
        {notSent > 0 && (
          <span className="text-amber-700 dark:text-amber-400">
            {t('notificationSettings.customerSms.notSent', { count: notSent })}
          </span>
        )}
      </div>
    </div>
  );
}

