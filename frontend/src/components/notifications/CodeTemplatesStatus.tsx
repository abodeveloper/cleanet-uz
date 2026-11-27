import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { CompanyCodeTemplate } from '@/modules/notifications';

const TONE: Record<CompanyCodeTemplate['state'], string> = {
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
  unknown: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
  moderation: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400',
  in_process: 'bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400',
  pending: 'bg-muted text-muted-foreground',
  missing: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400',
};

/**
 * Kod SMS'ining korxona nomi bilan Eskiz shablonlari — har turi va holati
 * (korxonaning «SMS» sahifasi va super admin kartasi BITTA ko'rinish).
 */
export function CodeTemplatesStatus({
  items,
  showError = false,
}: {
  items: CompanyCodeTemplate[];
  /** Eskiz xato matni — faqat super adminga (texnik). */
  showError?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ul className="divide-y divide-border/60 rounded-xl bg-muted/40">
      {items.map((it) => (
        <li key={it.kind} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
          <span className="min-w-0">
            <span className="block text-sm font-medium">
              {t(`notificationSettings.customerSms.codeKind.${it.kind}`)}
            </span>
            {showError && it.error ? (
              <span className="block text-xs text-amber-700 dark:text-amber-400">{it.error}</span>
            ) : null}
          </span>
          <span
            className={cn(
              'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
              TONE[it.state],
            )}
          >
            {t(`notificationSettings.customerSms.codeState.${it.state}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}
