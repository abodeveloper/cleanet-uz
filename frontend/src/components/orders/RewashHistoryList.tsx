import { Droplets, RefreshCw, User } from 'lucide-react';
import type { RewashHistoryEntry } from '@/modules/orders';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

interface RewashHistoryListProps {
  entries: RewashHistoryEntry[] | undefined;
  isLoading?: boolean;
}

/**
 * Qayta yuvish qaytarilishlari — xronologik (1-marta … oxirgi).
 * Dialog va buyum sahifasi umumiy.
 */
export function RewashHistoryList({
  entries,
  isLoading,
}: RewashHistoryListProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles, rewashCategories } = useLabels();

  if (isLoading) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    );
  }

  const events = [...(entries ?? [])].reverse();
  if (events.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        {t('tasks.queue.rewashHistoryEmpty')}
      </p>
    );
  }

  return (
    <ol className="space-y-2">
      {events.map((e, index) => {
        const who = e.returnedByName
          ? `${e.returnedByName}${
              e.returnedByRole
                ? ` · ${roles[e.returnedByRole] ?? e.returnedByRole}`
                : ''
            }`
          : e.returnedByRole
            ? (roles[e.returnedByRole] ?? e.returnedByRole)
            : null;
        return (
          <li
            key={`${e.returnedAt ?? 'n'}-${index}`}
            className="rounded-xl border border-orange-200/90 bg-orange-50/50 p-3.5 text-sm dark:border-orange-800/40 dark:bg-orange-950/25"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-orange-900 dark:text-orange-100">
                <RefreshCw className="size-3.5" />
                {t('tasks.queue.rewashHistoryItem', { count: index + 1 })}
              </span>
              {e.returnedAt ? (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {formatDateTime(e.returnedAt)}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 leading-snug text-foreground">
              {formatRewashDisplay(rewashCategories, {
                category: e.rewashCategory,
                extraCategories: e.rewashExtraCategories,
                note: e.rewashReason,
              }) || t('tasks.queue.rewashHistoryNoReason')}
            </p>
            {e.washers?.length > 0 ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Droplets className="size-3.5 shrink-0" />
                {t('tasks.queue.rewashHistoryWashedBy', {
                  who: e.washers.join(', '),
                })}
              </p>
            ) : null}
            {who ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <User className="size-3.5 shrink-0" />
                {t('tasks.queue.rewashHistoryBy', { who })}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
