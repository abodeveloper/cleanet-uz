import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useItemWorks, type WorkshopLineView } from '@/modules/item-works';
import { lineSignalRow, useWorkshopOps, type WorkshopWorker } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { collectItemPhysicalLocations, placeWithArea } from '@/modules/orders/utils/physical-locations';
import { useAuthStore } from '@/stores/auth-store';
import { AttentionList } from '../AttentionList';
import { LineBriefCard } from './LineBriefCard';
import { ItemStatusBoard } from './ItemStatusBoard';
import { unheldWorker } from './use-line-team';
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
  usual: number | null;
};

/**
 * Bo'limning ASOSIY sahifasi (ofis), maket `2026-12-20-sex-1`: avval nima
 * e'tibor so'rayapti, keyin buyumlar qayerda, keyin kim nima qilyapti. Ishning
 * o'zi — «Yuvish» / «Qadoqlash». Buyurtma kesimi — «Sex → Umumiy» da.
 */
export function LineOverview({ line, known }: { line: WorkshopLineView; known: string[] }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWorkshopOps(true, line.id === 'all' ? null : line.id);
  const owner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const works = useItemWorks();
  if (isError && !data) {
    return (
      <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
    );
  }
  if (!data) return <LoadingState />;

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
        usual: i.usualMinutes ?? null,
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
        usual: i.usualMinutes ?? null,
      })),
    ...laborRows(data.packagers, t('linePage.doing.pack')),
    ...laborRows([unheldWorker(data.unheld.pack, t('linePage.unheld'))], t('linePage.doing.pack')),
  ].sort((a, b) => b.minutes - a.minutes);

  const { free, away } = data.people;
  return (
    <div className="space-y-6">
      <AttentionList rows={data.signals.map((signal) => lineSignalRow(signal, line.id, owner, t))} />
      <ItemStatusBoard line={line} board={data} />

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t('linePage.whoDoesWhat')}</h2>
        {rows.length ? <NowTable rows={rows} /> : <EmptyState title={t('linePage.nobodyWorks')} />}
        <p className="text-sm text-muted-foreground">
          {free.length ? (
            <>
              {t('linePage.free')}: <span className="font-medium text-foreground">{free.join(', ')}</span>
            </>
          ) : (
            t('linePage.freeNone')
          )}
          {away.length ? (
            <>
              . {t('linePage.away')}:{' '}
              <span className="font-medium text-foreground">
                {away
                  .map((w) => `${w.name} (${[...w.jobs.map((j) => t(`washLines.job.${j}`)), ...w.works].join(', ')})`)
                  .join(', ')}
              </span>
            </>
          ) : null}
        </p>
      </section>

      <LineBriefCard lineId={line.id} lineName={line.name} />
    </div>
  );
}

function NowTable({ rows }: { rows: NowRow[] }) {
  const { t } = useTranslation();
  const since = (r: NowRow) => (
    <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
      {formatDurationMinutes(r.minutes, t)}
      {r.stuck ? (
        <Badge variant="warning">
          {r.usual === null ? t('linePage.stuck') : t('linePage.usually', { time: formatDurationMinutes(r.usual, t) })}
        </Badge>
      ) : null}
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
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="font-semibold">{r.worker}</p>
              {since(r)}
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
