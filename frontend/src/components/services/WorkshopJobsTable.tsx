import { useState } from 'react';
import { Droplets, Package, Pencil, Shirt, type LucideIcon } from 'lucide-react';
import { EmptyState, UserAvatar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { jobColumns, type JobColumn, type WashLinesOverview } from '@/modules/services';
import { WashLineWorkerDialog } from './WashLineWorkerDialog';

type Worker = WashLinesOverview['workers'][number];

function Jobs({ worker, column }: { worker: Worker; column: JobColumn }) {
  const { t } = useTranslation();
  const jobs: { key: string; icon: LucideIcon; label: string }[] = [
    ...(column.lineId && worker.wash.includes(column.lineId) ? [{ key: 'wash', icon: Droplets, label: t('washLines.job.wash') }] : []),
    ...column.works
      .filter((w) => worker.works.includes(w.grant))
      .map((w) => ({ key: w.grant, icon: Shirt, label: `${w.name} · ${w.kind.toLowerCase()}` })),
    ...(column.lineId && worker.pack.includes(column.lineId) ? [{ key: 'pack', icon: Package, label: t('washLines.job.pack') }] : []),
  ];
  if (!jobs.length) return <span className="text-sm text-muted-foreground">{t('washLines.noJob')}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {jobs.map(({ key, icon: Icon, label }) => (
        <span key={key} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-sm font-medium">
          <Icon className="size-3.5 text-muted-foreground" aria-hidden />
          {label}
        </span>
      ))}
    </span>
  );
}

/** «Kim nima qila oladi»: qatorda xodim, ustunda bo'lim (maket `2026-12-15-sex-1`). */
export function WorkshopJobsTable({ data }: { data: WashLinesOverview }) {
  const { t } = useTranslation();
  const [workerId, setWorkerId] = useState<string | null>(null);
  const columns = jobColumns(data);
  const worker = data.workers.find((w) => w.id === workerId);
  if (!data.workers.length) return <EmptyState title={t('operations.workshop.noWorkers')} />;
  const title = (c: JobColumn) => c.name ?? t(data.lines.length ? 'washLines.loose' : 'washLines.jobsColumn');
  const edit = (w: Worker) => (
    <Button type="button" variant="outline" onClick={() => setWorkerId(w.id)} aria-label={`${t('washLines.change')}: ${w.fullName}`}>
      <Pencil className="size-4" />
      {t('washLines.change')}
    </Button>
  );
  return (
    <>
      <Card className="overflow-hidden max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('linePage.cols.who')}</TableHead>
              {columns.map((c) => (
                <TableHead key={c.lineId ?? 'none'}>{title(c)}</TableHead>
              ))}
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.workers.map((w) => (
              <TableRow key={w.id}>
                <TableCell>
                  <span className="flex items-center gap-3">
                    <UserAvatar fullName={w.fullName} className="size-9 shrink-0" />
                    <span className="font-semibold">{w.fullName}</span>
                  </span>
                </TableCell>
                {columns.map((c) => (
                  <TableCell key={c.lineId ?? 'none'}>
                    <Jobs worker={w} column={c} />
                  </TableCell>
                ))}
                <TableCell className="text-right">{edit(w)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <ul className="space-y-3 md:hidden">
        {data.workers.map((w) => (
          <li key={w.id}>
            <Card className="space-y-3 p-4">
              <span className="flex items-center gap-3">
                <UserAvatar fullName={w.fullName} className="size-9 shrink-0" />
                <span className="min-w-0 flex-1 font-semibold">{w.fullName}</span>
                {edit(w)}
              </span>
              {columns.map((c) => (
                <div key={c.lineId ?? 'none'} className="space-y-1.5">
                  {data.lines.length ? <p className="text-sm text-muted-foreground">{title(c)}</p> : null}
                  <Jobs worker={w} column={c} />
                </div>
              ))}
            </Card>
          </li>
        ))}
      </ul>
      {worker ? <WashLineWorkerDialog data={data} worker={worker} onClose={() => setWorkerId(null)} /> : null}
    </>
  );
}
