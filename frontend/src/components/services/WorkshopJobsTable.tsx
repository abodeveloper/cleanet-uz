import { Link } from 'react-router-dom';
import { EmptyState, UserAvatar } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { ALL_LINES, LOOSE_LINE, jobColumns, type JobColumn, type WashLinesOverview } from '@/modules/services';
import { JOB_CHIP, JOB_ICON, type JobTone } from './job-tone';

type Worker = WashLinesOverview['workers'][number];

function Jobs({ worker, column }: { worker: Worker; column: JobColumn }) {
  const { t } = useTranslation();
  const jobs: { key: string; tone: JobTone; label: string }[] = [
    ...(column.lineId && worker.wash.includes(column.lineId) ? [{ key: 'wash', tone: 'wash' as const, label: t('washLines.job.wash') }] : []),
    ...column.works
      .filter((w) => worker.works.includes(w.grant))
      .map((w) => ({ key: w.grant, tone: 'work' as const, label: `${w.name} · ${w.kind.toLowerCase()}` })),
    ...(column.lineId && worker.pack.includes(column.lineId) ? [{ key: 'pack', tone: 'pack' as const, label: t('washLines.job.pack') }] : []),
  ];
  if (!jobs.length) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {jobs.map(({ key, tone, label }) => {
        const Icon = JOB_ICON[tone];
        return (
          <span key={key} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', JOB_CHIP[tone])}>
            <Icon className="size-3.5" aria-hidden />
            {label}
          </span>
        );
      })}
    </span>
  );
}

/**
 * «Xodimlar» tabi: qatorda xodim, ustunda bo‘lim — butun tsexni bir qarashda
 * ko‘rish. Tahrir yo‘q (egasi, 2026-12-21): ish bo‘lim sahifasida
 * o‘zgartiriladi, ustun nomi o‘sha sahifaga olib boradi — bir fakt bitta joyda.
 */
export function WorkshopJobsTable({ data }: { data: WashLinesOverview }) {
  const { t } = useTranslation();
  const columns = jobColumns(data);
  if (!data.workers.length) return <EmptyState title={t('operations.workshop.noWorkers')} />;
  // Bo‘lim ochilmagan korxonada yagona ustun — «Bitta navbat» sahifasi.
  const title = (c: JobColumn) => c.name ?? t(data.lines.length ? 'washLines.loose' : 'washLines.single');
  const head = (c: JobColumn) => (
    <Link
      to={`/workshop/lines/${c.lineId && c.lineId !== ALL_LINES ? c.lineId : LOOSE_LINE}`}
      className="text-primary-strong underline-offset-4 hover:underline"
    >
      {title(c)}
    </Link>
  );
  return (
    <>
      <Card className="overflow-hidden max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('linePage.cols.who')}</TableHead>
              {columns.map((c) => (
                <TableHead key={c.lineId ?? 'none'}>{head(c)}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.workers.map((w) => (
              <TableRow key={w.id}>
                <TableCell>
                  <span className="flex items-center gap-3">
                    <UserAvatar fullName={w.fullName} avatarUrl={w.avatarUrl} className="size-9 shrink-0" />
                    <span className="font-semibold">{w.fullName}</span>
                  </span>
                </TableCell>
                {columns.map((c) => (
                  <TableCell key={c.lineId ?? 'none'}>
                    <Jobs worker={w} column={c} />
                  </TableCell>
                ))}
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
                <UserAvatar fullName={w.fullName} avatarUrl={w.avatarUrl} className="size-9 shrink-0" />
                <span className="min-w-0 flex-1 font-semibold">{w.fullName}</span>
              </span>
              {columns.map((c) => (
                <div key={c.lineId ?? 'none'} className="space-y-1.5">
                  <p className="text-sm">{head(c)}</p>
                  <Jobs worker={w} column={c} />
                </div>
              ))}
            </Card>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{t('washLines.peopleHint')}</p>
    </>
  );
}
