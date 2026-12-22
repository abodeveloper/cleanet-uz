import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { workshopLinePath, type WorkshopLineView } from '@/modules/item-works';
import type { ItemStep, WorkshopKindRow, WorkshopReport } from '@/modules/operations';
import { DryingDialog } from './DryingDialog';

type Steps = Partial<Record<ItemStep, number>>;
const sum = (steps: Steps, keys: ItemStep[]) => keys.reduce((n, s) => n + (steps[s] ?? 0), 0);

type Stage = {
  key: 'washQueue' | 'washing' | 'drying' | 'extra' | 'packQueue' | 'packaging';
  steps: ItemStep[];
  sub: string | null;
  /** Havola yoki shu sahifada ochiladigan oyna. */
  to: string | (() => void);
};

/**
 * Bo'limdagi buyumlarning joriy holati — ofis «Asosiy» doskasi.
 * Son va bosqich — serverdan (`steps`, `byKind`): bu yerda qayta hisoblanganda
 * xodimi yo'q yoki 50 tadan keyingi buyum tushib qolardi (egasi, 2026-12-20).
 */
export function ItemStatusBoard({ line, board }: { line: WorkshopLineView; board: WorkshopReport }) {
  const { t } = useTranslation();
  const [drying, setDrying] = useState(false);
  const { steps, summary, doneToday } = board;
  const time = (minutes: number) => formatDurationMinutes(minutes, t);
  const oldest = (step: ItemStep) =>
    steps[step] && board.oldest[step] !== undefined ? t('linePage.status.oldest', { time: time(board.oldest[step]!) }) : null;
  // Sariq karta o'z sababini aytsin: «bugun 8 ta tugadi» sariq hoshiya bilan mos emas.
  const working = (step: ItemStep, done: number) =>
    (board.late[step] ? oldest(step) : null) ?? t('linePage.status.doneToday', { count: done });
  const works = line.steps.filter((s) => s.kind === 'work');
  const page = (step: string, tab?: string) => `${workshopLinePath(line.id, step)}${tab ? `?tab=${tab}` : ''}`;
  const extraSteps: ItemStep[] = ['before_work', 'after_work'];

  const stages: Stage[] = [
    { key: 'washQueue', steps: ['wash_queue'], sub: oldest('wash_queue'), to: page('wash', 'queue') },
    { key: 'washing', steps: ['washing'], sub: working('washing', doneToday.wash), to: page('wash') },
    // Quritish ishdan OLDIN: ho'l parda dazmollanmaydi (egasi, 2026-12-20).
    {
      key: 'drying',
      steps: ['drying'],
      sub: board.drying.soon
        ? t('linePage.status.dryingSoon', { count: board.drying.soon })
        : board.drying.nextMinutes !== null
          ? t('linePage.status.dryingNext', { time: time(board.drying.nextMinutes) })
          : null,
      to: () => setDrying(true),
    },
    ...(works.length || sum(steps, extraSteps)
      ? [
          {
            key: 'extra' as const,
            steps: extraSteps,
            sub:
              works.length === 1
                ? t('linePage.status.extraOnly', { name: works[0]!.name ?? '', kinds: works[0]!.kinds.join(', ').toLowerCase() })
                : works.map((w) => w.name).join(', ') || null,
            to: works.length ? page(works[0]!.key) : workshopLinePath(line.id),
          },
        ]
      : []),
    { key: 'packQueue', steps: ['pack_queue'], sub: oldest('pack_queue'), to: page('pack', 'queue') },
    { key: 'packaging', steps: ['packaging'], sub: working('packaging', doneToday.pack), to: page('pack') },
  ];
  const total = stages.reduce((n, s) => n + sum(steps, s.steps), 0);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-base font-semibold">{t('linePage.status.title')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('linePage.status.inWorkshop')} <Count>{total}</Count>
          {summary.rewashCount ? (
            <>
              , {t('linePage.status.rewash')} <Count>{summary.rewashCount}</Count>
            </>
          ) : null}
          . {t('linePage.status.readyToday')} <Count>{doneToday.pack}</Count>
        </p>
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:flex xl:items-stretch">
        {stages.map((s, i) => (
          <li key={s.key} className="flex min-w-0 items-stretch gap-2 xl:flex-1 xl:items-center">
            {i ? <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground/50 xl:block" aria-hidden /> : null}
            <StageCard
              to={s.to}
              value={sum(steps, s.steps)}
              label={t(`linePage.status.${s.key}`)}
              sub={s.sub}
              late={sum(board.late, s.steps) > 0}
            />
          </li>
        ))}
      </ol>

      {board.byKind.length ? (
        <KindTable rows={board.byKind} withWork={board.hasWork} />
      ) : (
        <p className="text-sm text-muted-foreground">{t('linePage.status.empty')}</p>
      )}
      <DryingDialog items={board.queues.drying} open={drying} onClose={() => setDrying(false)} />
    </section>
  );
}

function Count({ children }: { children: number }) {
  const { t } = useTranslation();
  return <span className="font-semibold text-foreground tabular-nums">{t('linePage.status.pieces', { count: children })}</span>;
}

/** Hoshiya faqat uzoq turib qolgan buyumi bor bosqichda: rang ma'noli bo'lsin. */
function StageCard({ to, value, label, sub, late }: { to: Stage['to']; value: number; label: string; sub: string | null; late: boolean }) {
  const { t } = useTranslation();
  const className = cn(
    'flex h-full min-w-0 flex-1 flex-col rounded-xl border bg-card px-3 py-2.5 text-left shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40 sm:px-4 xl:px-3 2xl:px-4',
    late ? 'border-amber-500' : 'border-transparent',
  );
  const body = (
    <>
      <span className="text-2xl font-semibold leading-tight tabular-nums">{value}</span>
      {/* Olti karta bir qatorda: «Qadoqlanmoqda» 14px da bo'linib «…moqd/a» bo'lardi. */}
      <span className="mt-0.5 text-sm font-medium break-words xl:text-[13px] xl:tracking-tight 2xl:text-sm 2xl:tracking-normal">{label}</span>
      {sub ? (
        <span className={cn('text-xs', late ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground')}>{sub}</span>
      ) : null}
      {late ? <span className="sr-only">{t('linePage.stuck')}</span> : null}
    </>
  );
  return typeof to === 'string' ? (
    <Link to={to} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={to} className={className}>
      {body}
    </button>
  );
}

type Cell = { key: string; label: string; value: number | null; sub: string | null; strong?: boolean };

function KindTable({ rows, withWork }: { rows: WorkshopKindRow[]; withWork: boolean }) {
  const { t } = useTranslation();
  const cellsOf = (row: WorkshopKindRow): Cell[] => {
    const { steps } = row;
    const extra = sum(steps, ['before_work', 'after_work']);
    return [
      {
        key: 'wash',
        label: t('washLines.job.wash'),
        value: sum(steps, ['wash_queue', 'washing']),
        sub: steps.washing ? t('linePage.status.ofWashing', { count: steps.washing }) : null,
      },
      { key: 'dry', label: t('linePage.status.dryingCol'), value: row.hasDrying ? (steps.drying ?? 0) : null, sub: null },
      ...(withWork
        ? [
            {
              key: 'extra',
              label: t('linePage.status.extra'),
              value: row.hasWork ? extra : null,
              sub: extra
                ? row.workActive
                  ? row.works.join(', ').toLowerCase()
                  : t('linePage.status.waitsWork', { works: row.works.join(', ').toLowerCase() })
                : null,
            },
          ]
        : []),
      {
        key: 'pack',
        label: t('washLines.job.pack'),
        value: sum(steps, ['pack_queue', 'packaging']),
        sub: steps.packaging ? t('linePage.status.ofPackaging', { count: steps.packaging }) : null,
      },
      { key: 'total', label: t('linePage.status.rowTotal'), value: Object.values(steps).reduce((n, v) => n + (v ?? 0), 0), sub: null },
      { key: 'ready', label: t('linePage.status.readyCol'), value: row.doneToday, sub: null },
    ];
  };
  const name = (row: WorkshopKindRow): ReactNode => (
    <span className="flex items-center gap-3">
      <ServiceArt flat name={row.name} kind={row.itemKind} size={36} />
      <span className="font-medium">{row.name}</span>
    </span>
  );
  return (
    <>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('linePage.status.kind')}</TableHead>
              {cellsOf(rows[0]!).map((c) => (
                <TableHead key={c.key} className="text-center">
                  {c.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key}>
                <TableCell>{name(row)}</TableCell>
                {cellsOf(row).map((c) => (
                  <TableCell key={c.key} className="text-center">
                    <CellValue value={c.value} />
                    {c.sub ? <p className="text-xs text-muted-foreground">{c.sub}</p> : null}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-2 md:hidden">
        {rows.map((row) => (
          <li key={row.key} className="rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
            {name(row)}
            <dl className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3">
              {cellsOf(row).map((c) => (
                <div key={c.key} className="min-w-0">
                  <dd>
                    <CellValue value={c.value} />
                  </dd>
                  <dt className="text-xs text-muted-foreground">{c.label}</dt>
                  {c.sub ? <dd className="text-xs text-muted-foreground">{c.sub}</dd> : null}
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Chiziqcha — bunday bosqich bu turda umuman yo'q; 0 — bor, lekin hozir bo'sh. */
export function CellValue({ value }: { value: number | null }) {
  return value === null ? (
    <span className="text-muted-foreground/50" aria-label="—">
      —
    </span>
  ) : (
    <span className={cn('text-base tabular-nums', value ? 'font-semibold' : 'text-muted-foreground/60')}>{value}</span>
  );
}
