import { RefreshCw, User, Droplets } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useItemRewashHistory } from '@/modules/orders';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

interface RewashHistoryDialogProps {
  itemId: string;
  shortId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RewashHistoryDialog({
  itemId,
  shortId,
  open,
  onOpenChange,
}: RewashHistoryDialogProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles, rewashCategories } = useLabels();
  const { data, isLoading } = useItemRewashHistory(itemId, open);

  // Backend eng yangi birinchi qaytaradi — xronologik (eskisi = 1-marta) ko'rsatamiz.
  const events = [...(data ?? [])].reverse();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="size-4 text-orange-600" />
            {t('tasks.queue.rewashHistoryTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('tasks.queue.rewashHistoryDesc', { shortId })}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : events.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('tasks.queue.rewashHistoryEmpty')}
            </p>
          ) : (
            <ol className="space-y-2">
              {events.map((e, index) => {
                const who = e.returnedByName
                  ? `${e.returnedByName}${
                      e.returnedByRole ? ` · ${roles[e.returnedByRole] ?? e.returnedByRole}` : ''
                    }`
                  : e.returnedByRole
                    ? roles[e.returnedByRole] ?? e.returnedByRole
                    : null;
                return (
                  <li
                    key={index}
                    className="rounded-lg border border-orange-200 bg-orange-50/60 p-3 text-sm dark:border-orange-800/50 dark:bg-orange-950/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-orange-900 dark:text-orange-100">
                        <RefreshCw className="size-3.5" />
                        {t('tasks.queue.rewashHistoryItem', { count: index + 1 })}
                      </span>
                      {e.returnedAt && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatDateTime(e.returnedAt)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-foreground">
                      {formatRewashDisplay(rewashCategories, {
                        category: e.rewashCategory,
                        extraCategories: e.rewashExtraCategories,
                        note: e.rewashReason,
                      }) || t('tasks.queue.rewashHistoryNoReason')}
                    </p>
                    {e.washers?.length > 0 && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Droplets className="size-3.5" />
                        {t('tasks.queue.rewashHistoryWashedBy', {
                          who: e.washers.join(', '),
                        })}
                      </p>
                    )}
                    {who && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <User className="size-3.5" />
                        {t('tasks.queue.rewashHistoryBy', { who })}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
