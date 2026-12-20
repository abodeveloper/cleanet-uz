import { useState } from 'react';
import { Droplets, Package, Shirt, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { InfoCallout } from '@/components/common';
import { isSeparateLine, jobColumns, useChangeWashLines, type WashLinesOverview } from '@/modules/services';

const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);

function JobRow({
  id,
  icon: Icon,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-muted/40 px-3 transition-colors hover:bg-muted/70">
      <Checkbox id={id} checked={checked} onCheckedChange={onChange} />
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="text-sm font-medium">{label}</span>
      {hint ? <span className="ml-auto text-right text-sm text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

/**
 * Xodim qaysi bo'limda qaysi ishni qila oladi (egasi, 2026-12-15): «Rotorda
 * faqat yuvadi, Nozikda hammasini». Ilgari ishlar va bo'limlar alohida ikki
 * ro'yxat edi va har ish hamma bo'limiga tegardi.
 */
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
  const change = useChangeWashLines();
  const [jobs, setJobs] = useState({ wash: worker.wash, pack: worker.pack });
  const [works, setWorks] = useState(worker.works);
  const none = !jobs.wash.length && !jobs.pack.length && !works.length;
  const both = (own: { wash: string[]; pack: string[] }, lineId: string) =>
    isSeparateLine(data, lineId) && own.wash.includes(lineId) && own.pack.includes(lineId);
  // Eski nomuvofiqlik saqlashni to'smaydi (server ham shunday), yangisi to'sadi.
  const blocked = jobs.wash.some((id) => both(jobs, id) && !both(worker, id));
  const job = (side: 'wash' | 'pack', lineId: string) => (
    <JobRow
      id={`job-${side}-${lineId}`}
      icon={side === 'wash' ? Droplets : Package}
      label={t(`washLines.job.${side}`)}
      checked={jobs[side].includes(lineId)}
      onChange={() => setJobs((v) => ({ ...v, [side]: toggle(v[side], lineId) }))}
    />
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{worker.fullName}</DialogTitle>
          <DialogDescription>{t(data.lines.length ? 'washLines.whereHint' : 'washLines.jobs')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          {jobColumns(data).map((c) => (
            <fieldset key={c.lineId ?? 'none'} className="space-y-1">
              {data.lines.length ? (
                <legend className="mb-1.5">
                  <span className="block text-sm font-semibold">{c.name ?? t('washLines.loose')}</span>
                  <span className="block text-sm text-muted-foreground">{c.kinds.join(', ') || t('washLines.noCategories')}</span>
                </legend>
              ) : null}
              {c.lineId ? job('wash', c.lineId) : null}
              {c.works.map((w) => (
                <JobRow
                  key={w.grant}
                  id={`work-${w.grant}`}
                  icon={Shirt}
                  label={w.name}
                  hint={t('washLines.onlyKind', { name: w.kind.toLowerCase() })}
                  checked={works.includes(w.grant)}
                  onChange={() => setWorks((v) => toggle(v, w.grant))}
                />
              ))}
              {c.lineId ? job('pack', c.lineId) : null}
              {c.lineId && both(jobs, c.lineId) ? <InfoCallout tone="warning">{t('washLines.policyPickOne')}</InfoCallout> : null}
            </fieldset>
          ))}
          <p className="text-sm text-muted-foreground">{t('washLines.payHint')}</p>
        </DialogBody>
        <DialogFooter>
          {none ? (
            <p aria-live="polite" className="order-last text-sm text-muted-foreground sm:order-none sm:mr-auto sm:self-center">
              {t('washLines.pickOne')}
            </p>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={change.isPending || none || blocked}
            onClick={() => change.mutate({ kind: 'worker', id: worker.id, ...jobs, works }, { onSuccess: onClose })}
          >
            {t(change.isPending ? 'common.actions.saving' : 'common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
