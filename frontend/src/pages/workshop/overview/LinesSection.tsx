import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { workshopLinePath } from '@/modules/item-works';
import type { ItemStep, WorkshopOverview } from '@/modules/operations';
import { CellValue } from '../line/ItemStatusBoard';
import { lineName } from './line-name';

const COLUMNS: { key: string; steps: ItemStep[] }[] = [
  { key: 'washQueue', steps: ['wash_queue'] },
  { key: 'washing', steps: ['washing'] },
  { key: 'drying', steps: ['drying'] },
  { key: 'extra', steps: ['before_work', 'after_work'] },
  { key: 'packQueue', steps: ['pack_queue'] },
  { key: 'packaging', steps: ['packaging'] },
];

type Line = WorkshopOverview['lines'][number];

/** Har bo'limda nechta buyum qaysi bosqichda; bosilsa bo'limning o'zi ochiladi. */
export function LinesSection({ lines }: { lines: Line[] }) {
  const { t } = useTranslation();
  const total = lines.reduce((n, l) => n + Object.values(l.steps).reduce((a, b) => a + b, 0), 0);
  const cells = (line: Line) =>
    COLUMNS.map((c) => ({
      key: c.key,
      label: t(`linePage.status.${c.key}`),
      value: c.key === 'extra' && !line.hasWork ? null : c.steps.reduce((n, s) => n + line.steps[s], 0),
    }));
  const state = (line: Line) =>
    line.signals ? (
      <Badge variant="warning" className="whitespace-nowrap">
        {t('workshopOverview.problems', { count: line.signals })}
        <ChevronRight className="ml-1 size-3.5" aria-hidden />
      </Badge>
    ) : (
      <Badge variant="success" className="whitespace-nowrap">
        {t('workshopOverview.noProblems')}
      </Badge>
    );
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t('workshopOverview.lines')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('linePage.status.inWorkshop')}{' '}
          <span className="font-semibold text-foreground tabular-nums">{t('workshopOverview.total', { count: total })}</span>
        </p>
      </div>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('workshopOverview.line')}</TableHead>
              {COLUMNS.map((c) => (
                <TableHead key={c.key} className="text-center">
                  {t(`linePage.status.${c.key}`)}
                </TableHead>
              ))}
              <TableHead>{t('workshopOverview.stateCol')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="font-semibold">
                  <Link to={workshopLinePath(line.id)} className="hover:underline">
                    {lineName(line, t)}
                  </Link>
                </TableCell>
                {cells(line).map((c) => (
                  <TableCell key={c.key} className="text-center">
                    <CellValue value={c.value} />
                  </TableCell>
                ))}
                <TableCell>
                  <Link to={workshopLinePath(line.id)}>{state(line)}</Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-2 md:hidden">
        {lines.map((line) => (
          <li key={line.id}>
            <Link to={workshopLinePath(line.id)} className="block rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{lineName(line, t)}</span>
                {state(line)}
              </span>
              <span className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3">
                {cells(line).map((c) => (
                  <span key={c.key} className="min-w-0">
                    <CellValue value={c.value} />
                    <span className="block text-xs text-muted-foreground">{c.label}</span>
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
