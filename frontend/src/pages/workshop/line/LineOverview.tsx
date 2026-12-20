import { ChevronRight, Droplets, Gauge, MapPin, Package, RefreshCw, Shirt, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useItemWorks, workshopLinePath, type WorkshopLineStep, type WorkshopLineView } from '@/modules/item-works';
import type { WorkshopWorker } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { collectItemPhysicalLocations, placeWithArea } from '@/modules/orders/utils/physical-locations';
import { MetricCard } from '@/pages/dashboard/_components';
import { ItemStatusBoard } from './ItemStatusBoard';
import { useDoneCount } from './labor-query';
import { spotlightClass } from './spotlight-card';
import { unheldWorker, useLineTeam } from './use-line-team';
import { inLine, minutesSince } from './work-facts';

type NowRow = {
  key: string;
  worker: string;
  /** Qaysi bosqich: yuvyapti, qadoqlayapti yoki ish nomi. */
  doing: string;
  item: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  place: string | null;
  minutes: number;
  stuck: boolean;
};

/**
 * Bo'limning ASOSIY sahifasi (ofis): buyum holati (pipeline + turlar),
 * bosqich sonlari, kim nima qilyapti, diqqat. Ishning o'zi — «Yuvish» /
 * «Qadoqlash». Holat kesimi — buyum (egasi, 2026-12-17); buyurtma kesimi keyinroq.
 */
export function LineOverview({ line, known }: { line: WorkshopLineView; known: string[] }) {
  const { t } = useTranslation();
  const { data, isError, refetch, busyElsewhere } = useLineTeam(line.id);
  const works = useItemWorks();
  if (isError && !data) {
    return (
      <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
    );
  }
  if (!data) return <LoadingState />;
  const { summary } = data;

  const laborRows = (workers: WorkshopWorker[], doing: string): NowRow[] =>
    workers.flatMap((w) =>
      w.items.map((i) => ({
        key: `${w.workerId}:${i.itemId}`,
        worker: w.workerName,
        doing,
        item: i.serviceName,
        shortId: i.shortId,
        orderId: i.orderId,
        orderNumber: i.orderNumber,
        place:
          collectItemPhysicalLocations(i, { itemStatus: i.itemStatus }).find((p) => p.current)?.value ??
          (placeWithArea(i.intakeLocation, i.intakeAreaName) || null),
        minutes: i.durationMinutes,
        stuck: i.isStuck,
      })),
    );
  const activeWorks = (works.data?.items ?? []).filter((i) => i.startedAt);
  const rows: NowRow[] = [
    ...laborRows(data.washers, t('linePage.doing.wash')),
    ...laborRows([unheldWorker(data.unheld.wash, t('linePage.unheld'))], t('linePage.doing.wash')),
    ...activeWorks
      .filter((i) => inLine(i.washLineId, line.id, known))
      .map((i) => ({
        key: `${i.itemId}:${i.workId}`,
        worker: i.workerName ?? '—',
        doing: i.workName,
        item: i.itemName || i.serviceName,
        shortId: i.shortId,
        orderId: i.orderId,
        orderNumber: i.orderNumber,
        place: i.location,
        minutes: minutesSince(i.startedAt),
        stuck: i.isStuck,
      })),
    ...laborRows(data.packagers, t('linePage.doing.pack')),
    ...laborRows([unheldWorker(data.unheld.pack, t('linePage.unheld'))], t('linePage.doing.pack')),
  ].sort((a, b) => b.minutes - a.minutes);

  const team = new Map([...data.washers, ...data.packagers].filter((w) => !w.inactive).map((w) => [w.workerId, w.workerName]));
  const busy = new Set([
    ...[...data.washers, ...data.packagers].filter((w) => w.activeCount).map((w) => w.workerId),
    ...busyElsewhere.keys(),
    ...activeWorks.map((i) => i.workerId),
  ]);
  const free = [...team].filter(([id]) => !busy.has(id)).map(([, name]) => name);

  const busiest = [
    { key: 'washer', label: t('operations.workshop.busiestWasher'), name: summary.busiestWasherName, count: summary.busiestWasherItems, hint: t('operations.workshop.hints.busiestWasher') },
    { key: 'packager', label: t('operations.workshop.busiestPackager'), name: summary.busiestPackagerName, count: summary.busiestPackagerItems, hint: t('operations.workshop.hints.busiestPackager') },
  ];

  return (
    <div className="space-y-6">
      <ItemStatusBoard line={line} board={data} />

      <div className="grid gap-4 md:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {line.steps.map((step) => (
          <StepCard key={step.key} lineId={line.id} step={step} known={known} />
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t('linePage.whoDoesWhat')}</h2>
        {rows.length ? <NowTable rows={rows} /> : <EmptyState title={t('linePage.nobodyWorks')} />}
        {free.length ? (
          <p className="text-sm text-muted-foreground">
            {t('linePage.free')}: <span className="font-medium text-foreground">{free.join(', ')}</span>
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t('linePage.attention')}</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label={t('operations.workshop.stuckCount')}
            value={summary.stuckCount}
            icon={TriangleAlert}
            tone={summary.stuckCount ? 'amber' : 'default'}
            hint={t('operations.workshop.hints.stuckCount')}
            sub={t(summary.stuckCount ? 'operations.workshop.stuckBusy' : 'operations.workshop.stuckClear')}
            className={spotlightClass(summary.stuckCount ? 'warning' : 'ok')}
          />
          <MetricCard
            label={t('operations.workshop.rewashCount')}
            value={summary.rewashCount}
            icon={RefreshCw}
            tone={summary.rewashCount ? 'red' : 'default'}
            hint={t('operations.workshop.hints.rewashCount')}
            sub={t(summary.rewashCount ? 'operations.workshop.rewashBusy' : 'operations.workshop.rewashClear')}
            className={spotlightClass(summary.rewashCount ? 'danger' : 'ok')}
          />
          {busiest.map(({ key, label, name, count, hint }) => (
            <MetricCard
              key={key}
              label={label}
              value={count > 0 && name ? name : '—'}
              icon={Gauge}
              tone={count > 0 ? 'blue' : 'default'}
              hint={hint}
              sub={count > 0 ? t('operations.workshop.activeItems', { count }) : t('operations.workshop.loadHintIdle')}
              className={spotlightClass(count > 0 ? 'info' : 'ok')}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

const STEP_ICON = { wash: Droplets, pack: Package, work: Shirt } as const;

/** Bosqichning uch soni bitta kartada; har son o'sha ro'yxatni ochadi. */
function StepCard({ lineId, step, known }: { lineId: string; step: WorkshopLineStep; known: string[] }) {
  const { t } = useTranslation();
  const to = workshopLinePath(lineId, step.key);
  const Icon = STEP_ICON[step.kind];
  const work = step.kind === 'work';
  return (
    <section className="rounded-xl bg-card p-4 shadow-[var(--shadow-card)]">
      <Link to={to} className="group flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{work ? step.name : t(`washLines.job.${step.kind}`)}</h2>
          {step.kinds.length ? (
            <span className="block truncate text-xs text-muted-foreground">{t('washLines.onlyKind', { name: step.kinds.join(', ').toLowerCase() })}</span>
          ) : null}
        </span>
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
      <div className="-mx-2 mt-3 flex justify-between gap-1">
        <StepNumber label={t('linePage.queue')} value={step.waiting} to={work ? to : `${to}?tab=queue`} />
        <StepNumber
          label={t(work ? 'itemWorks.active' : step.kind === 'wash' ? 'linePage.washing' : 'linePage.packing')}
          value={step.active}
          to={to}
        />
        {step.kind === 'work' ? (
          <WorkDone lineId={lineId} workKey={step.key.slice('work:'.length)} known={known} to={to} />
        ) : (
          <LaborDone lineId={lineId} side={step.kind} to={`${to}?tab=done&done_period=today`} />
        )}
      </div>
    </section>
  );
}

function StepNumber({ label, value, to }: { label: string; value: number | undefined; to: string }) {
  return (
    <Link to={to} className="min-w-0 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60">
      <p className="text-2xl font-semibold leading-tight tabular-nums">{value ?? '—'}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </Link>
  );
}

function LaborDone({ lineId, side, to }: { lineId: string; side: 'wash' | 'pack'; to: string }) {
  const { t } = useTranslation();
  return <StepNumber label={t('linePage.doneToday')} value={useDoneCount(lineId, side, 'today')} to={to} />;
}

function WorkDone({ lineId, workKey, known, to }: { lineId: string; workKey: string; known: string[]; to: string }) {
  const { t } = useTranslation();
  const { data } = useItemWorks();
  const done = data?.done.filter((i) => i.workKey === workKey && inLine(i.washLineId, lineId, known));
  return <StepNumber label={t('linePage.doneToday')} value={done?.length} to={to} />;
}

function NowTable({ rows }: { rows: NowRow[] }) {
  const { t } = useTranslation();
  const since = (r: NowRow) => (
    <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
      {formatDurationMinutes(r.minutes, t)}
      {r.stuck ? <Badge variant="warning">{t('linePage.stuck')}</Badge> : null}
    </span>
  );
  const order = (r: NowRow) => (
    <>
      <span className="mr-1.5 font-mono font-semibold text-foreground">{formatShortId(r.shortId)}</span>
      <Link to={`/orders/${r.orderId}`} className="hover:text-foreground hover:underline">
        {t('operations.orderNum', { number: r.orderNumber })}
      </Link>
    </>
  );
  return (
    <>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('linePage.cols.who')}</TableHead>
              <TableHead>{t('linePage.cols.doing')}</TableHead>
              <TableHead>{t('linePage.cols.item')}</TableHead>
              <TableHead>{t('linePage.cols.place')}</TableHead>
              <TableHead>{t('linePage.cols.since')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell className="font-semibold">{r.worker}</TableCell>
                <TableCell>{r.doing}</TableCell>
                <TableCell>
                  <p>{r.item}</p>
                  <p className="text-[13px] text-muted-foreground">{order(r)}</p>
                </TableCell>
                <TableCell>{r.place ?? '—'}</TableCell>
                <TableCell>{since(r)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((r) => (
          <li key={r.key} className="space-y-1 rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">{r.worker}</p>
              <span className="shrink-0">{since(r)}</span>
            </div>
            <p>
              {r.doing} · {r.item}
            </p>
            <p className="text-[13px] text-muted-foreground">{order(r)}</p>
            {r.place ? (
              <p className="flex items-center gap-1.5 text-[13px]">
                <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
                {r.place}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
