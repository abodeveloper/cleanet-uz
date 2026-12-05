import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * Shu oy sarfi: katta son, foiz va chiziq, qolgani. Rang — 80% dan sariq.
 * Tekin qism tugagach SMS to'xtamaydi — balansdan ketadi (2026-12-05), shuning
 * uchun qizil emas: «N qism balansdan ketdi». Chegarasizda faqat son.
 * Korxona «SMS» sahifasi va super admindagi korxona kartasi — BITTA ko'rinish.
 */
export function SmsUsageMeter({
  used,
  limit,
  notSent,
  fromBalance = 0,
}: {
  used: number;
  /** Tarifdagi tekin qismlar; 0 — cheklanmagan. */
  limit: number;
  notSent: number;
  /** Shu oy balansdan to'langan qismlar. */
  fromBalance?: number;
}) {
  const { t } = useTranslation();
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const quotaUsed = limit > 0 && used >= limit;
  const tone = pct >= 80 ? 'warning' : 'ok';
  const toneText =
    tone === 'warning' ? 'text-amber-600 dark:text-amber-400' : 'text-primary';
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
              tone === 'warning' ? 'bg-amber-500' : 'bg-primary',
            )}
            style={{ width: `${Math.max(pct, used > 0 ? 2 : 0)}%` }}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm tabular-nums">
        {quotaUsed ? (
          <span className="font-medium text-amber-700 dark:text-amber-400">
            {t('notificationSettings.customerSms.quotaUsed', { count: fromBalance })}
          </span>
        ) : limit > 0 ? (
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

