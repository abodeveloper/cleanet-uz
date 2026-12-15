import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

export type PeopleGroup = { key: string; title?: string; people: { id: string; name: string; active: number }[] };

/** Xodim tanlash oynasi — yuvish, qadoqlash va qo'shimcha ishda bir xil: kim bo'sh, kimda nechta buyum. */
export function AssignPeopleDialog({
  title,
  description,
  groups,
  pending,
  onAssign,
  onClose,
}: {
  title: string;
  description: string;
  /** `undefined` — hali yuklanmagan. */
  groups: PeopleGroup[] | undefined;
  pending: boolean;
  onAssign: (workerId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [workerId, setWorkerId] = useState('');
  const filled = groups?.filter((g) => g.people.length);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!filled ? (
            <LoadingState />
          ) : filled.length ? (
            filled.map((group) => (
                <fieldset key={group.key} className="space-y-1.5">
                  {group.title ? (
                    <legend className="mb-1.5 text-sm text-muted-foreground">{group.title}</legend>
                  ) : null}
                  {group.people.map((w) => {
                    const on = w.id === workerId;
                    return (
                      <label
                        key={w.id}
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
                          onChange={() => setWorkerId(w.id)}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">{w.name}</span>
                        <span className={w.active ? 'text-muted-foreground' : 'text-success'}>
                          {w.active
                            ? t('operations.workshop.activeItems', { count: w.active })
                            : t('operations.status.idle')}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
            ))
          ) : (
            <EmptyState bare title={t('operations.workshop.noWorkers')} />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" disabled={!workerId || pending} onClick={() => onAssign(workerId)}>
            {t('linePage.assign')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
