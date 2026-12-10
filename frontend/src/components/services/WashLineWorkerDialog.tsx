import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useChangeWashLines, type WashLinesOverview } from '@/modules/services';

type Row = { id: string; label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: () => void };

function Choices({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-sm font-medium">{title}</legend>
      {rows.map((r) => (
        <label key={r.id} htmlFor={`wlw-${r.id}`} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-muted/50">
          <Checkbox id={`wlw-${r.id}`} checked={r.checked} disabled={r.disabled} onCheckedChange={r.onChange} />
          <span className="text-sm">{r.label}</span>
          {r.hint ? <span className="ml-auto text-xs text-muted-foreground">{r.hint}</span> : null}
        </label>
      ))}
    </fieldset>
  );
}

/** Xodim: qaysi ishlarni qiladi va qaysi bo'limda. */
export function WashLineWorkerDialog({
  data,
  worker,
  onClose,
}: {
  data: WashLinesOverview;
  worker: WashLinesOverview['workers'][number];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const change = useChangeWashLines();
  const [both, setBoth] = useState(worker.both);
  const [works, setWorks] = useState(worker.works);
  const [lineIds, setLineIds] = useState(worker.lineIds);
  const main = worker.role === 'washer' ? 'wash' : 'pack';
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{worker.fullName}</DialogTitle>
          <DialogDescription>{roles[worker.role]}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          <div className="space-y-2">
            <Choices
              title={t('washLines.jobs')}
              rows={[
                ...(['wash', 'pack'] as const).map((job) => ({
                id: job,
                label: t(`washLines.job.${job}`),
                hint: job === main ? t('washLines.mainJob') : undefined,
                checked: job === main || both,
                disabled: job === main,
                onChange: () => setBoth((v) => !v),
                })),
                ...data.works.map((w) => ({
                  id: `work-${w.key}`,
                  label: w.name,
                  hint: data.categories
                    .filter((c) => w.categoryKeys.includes(c.key))
                    .map((c) => c.name)
                    .join(', '),
                  checked: works.includes(w.key),
                  onChange: () =>
                    setWorks((keys) => (keys.includes(w.key) ? keys.filter((k) => k !== w.key) : [...keys, w.key])),
                })),
              ]}
            />
            <p className="px-2 text-xs text-muted-foreground">{t('washLines.payHint')}</p>
          </div>
          {data.lines.length ? (
            <div className="space-y-2">
              <Choices
                title={t('washLines.workerLines')}
                rows={data.lines.map((l) => ({
                  id: l.id,
                  label: l.name,
                  checked: lineIds.includes(l.id),
                  onChange: () =>
                    setLineIds((ids) => (ids.includes(l.id) ? ids.filter((x) => x !== l.id) : [...ids, l.id])),
                }))}
              />
              <p className="px-2 text-xs text-muted-foreground">{t('washLines.allLinesHint')}</p>
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={change.isPending}
            onClick={() => change.mutate({ kind: 'worker', id: worker.id, lineIds, both, works }, { onSuccess: onClose })}
          >
            {t(change.isPending ? 'common.actions.saving' : 'common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
