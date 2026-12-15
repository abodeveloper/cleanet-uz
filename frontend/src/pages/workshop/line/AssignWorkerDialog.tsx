import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useWorkshopOps, type WorkshopItemCard } from '@/modules/operations';
import { formatShortId, useMeasureAndWash, useStartPackaging } from '@/modules/orders';
import type { Side } from './labor-query';

/**
 * Xodim tayinlash: kim bo'sh va kimda nechta buyum borligi ko'rinadi. Avval shu
 * bo'lim xodimlari, keyin qolganlari (yordamga chaqirish mumkin, taqiq emas).
 */
export function AssignWorkerDialog({
  item,
  side,
  lineId,
  onClose,
}: {
  item: WorkshopItemCard;
  side: Side;
  lineId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [workerId, setWorkerId] = useState('');
  // Bandlik butun sexdan: boshqa bo'limda yuvayotgan odam «bo'sh» ko'rinmasin.
  const all = useWorkshopOps();
  const own = useWorkshopOps(lineId !== 'all', lineId);
  const wash = useMeasureAndWash();
  const pack = useStartPackaging();
  const people = (side === 'wash' ? all.data?.washers : all.data?.packagers) ?? [];
  const here = new Set(((side === 'wash' ? own.data?.washers : own.data?.packagers) ?? []).map((w) => w.workerId));
  const groups =
    lineId === 'all'
      ? [{ key: 'own', people }]
      : [
          { key: 'own', people: people.filter((w) => here.has(w.workerId)) },
          { key: 'other', people: people.filter((w) => !here.has(w.workerId)) },
        ];
  const pending = wash.isPending || pack.isPending;
  const submit = () => {
    if (!workerId) return;
    if (side === 'wash') wash.mutate({ itemId: item.itemId, leadWasherId: workerId }, { onSuccess: onClose });
    else pack.mutate({ itemId: item.itemId, leadPackagerId: workerId }, { onSuccess: onClose });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(side === 'wash' ? 'linePage.assignWash' : 'linePage.assignPack')}</DialogTitle>
          <DialogDescription>
            {formatShortId(item.shortId)} · {item.serviceName} · №{'\u00a0'}
            {item.orderNumber}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!all.data || (lineId !== 'all' && !own.data) ? (
            <LoadingState />
          ) : people.length ? (
            groups.map((group) =>
              group.people.length ? (
                <fieldset key={group.key} className="space-y-1.5">
                  {group.key === 'other' ? (
                    <legend className="mb-1.5 text-sm text-muted-foreground">{t('linePage.otherLines')}</legend>
                  ) : null}
                  {group.people.map((w) => {
                    const on = w.workerId === workerId;
                    return (
                      <label
                        key={w.workerId}
                        className={cn(
                          'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40',
                          on ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                        )}
                      >
                        <input
                          type="radio"
                          name="assign-worker"
                          className="size-4 accent-[var(--color-primary)]"
                          checked={on}
                          onChange={() => setWorkerId(w.workerId)}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">{w.workerName}</span>
                        <span className={w.activeCount ? 'text-muted-foreground' : 'text-success'}>
                          {w.activeCount
                            ? t('operations.workshop.activeItems', { count: w.activeCount })
                            : t('operations.status.idle')}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              ) : null,
            )
          ) : (
            <EmptyState bare title={t('operations.workshop.noWorkers')} />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" disabled={!workerId || pending} onClick={submit}>
            {t('linePage.assign')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
