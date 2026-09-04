import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/** Telefon bo‘yicha mijoz qidiruvi — oddiy hint o‘rniga yumshoq status. */
export function PhoneCheckingStatus({ className }: { className?: string }) {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border border-primary/20',
        'bg-primary/8 px-3.5 py-2.5 text-sm text-primary dark:bg-primary/15',
        className,
      )}
    >
      <span className="relative flex size-2.5 shrink-0" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/55" />
        <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
      </span>
      <span className="min-w-0 font-medium">
        {t('customers.validation.phoneChecking')}
      </span>
    </div>
  );
}
