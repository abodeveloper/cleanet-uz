import { ChevronRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { workshopLinePath, type ItemWork, type WorkshopLineView } from '@/modules/item-works';
import type { WorkshopItemCard, WorkshopReport } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { placeWithArea } from '@/modules/orders/utils/physical-locations';
import { dryingState, isDryingItem } from '@/pages/tasks/drying-state';
import { inLine } from './work-facts';

type StageKey = 'washQueue' | 'washing' | 'extra' | 'drying' | 'packQueue' | 'packaging';

type KindRow = { name: string } & Record<StageKey, number>;

const STAGES: StageKey[] = ['washQueue', 'washing', 'extra', 'drying', 'packQueue', 'packaging'];

function bump(map: Map<string, KindRow>, name: string, stage: StageKey, seen: Set<string>, itemId: string) {
  const key = `${stage}:${itemId}`;
  if (seen.has(key)) return;
  seen.add(key);
  const row =
    map.get(name) ??
    ({ name, washQueue: 0, washing: 0, extra: 0, drying: 0, packQueue: 0, packaging: 0 } satisfies KindRow);
  row[stage] += 1;
  map.set(name, row);
}

/**
 * Bo'limdagi buyumlarning joriy holati — ofis «Asosiy» doskasi.
 * Manba: `getWorkshop` + `item-works`. Qurimoqda — washed + joy/vaqt;
 * alohida bo‘lim emas (egasi, 2026-12-17).
 */
export function ItemStatusBoard({
  line,
  known,
  board,
  works,
}: {
  line: WorkshopLineView;
  known: string[];
  board: WorkshopReport;
  works: ItemWork[];
}) {
  const { t } = useTranslation();
  const now = Date.now();
  const seen = new Set<string>();
  const byKind = new Map<string, KindRow>();

  const add = (items: WorkshopItemCard[], stage: StageKey) => {
    for (const i of items) bump(byKind, i.serviceName, stage, seen, i.itemId);
  };
  add(board.queues.wash, 'washQueue');
  for (const w of board.washers) add(w.items, 'washing');
  for (const i of works) {
    if (!inLine(i.washLineId, line.id, known)) continue;
    bump(byKind, i.itemName || i.serviceName, 'extra', seen, i.itemId);
  }

  const dryingItems = board.queues.pack.filter((i) => isDryingItem(i, now));
  const packOnly = board.queues.pack.filter((i) => !isDryingItem(i, now));
  add(dryingItems, 'drying');
  add(packOnly, 'packQueue');
  for (const w of board.packagers) add(w.items, 'packaging');

  const rows = [...byKind.values()].sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  const total = (stage: StageKey) => rows.reduce((n, r) => n + r[stage], 0);
  const packHref = `${workshopLinePath(line.id, 'pack')}?tab=queue`;

  const pipe: { key: StageKey; label: string; value: number; to: string }[] = [
    {
      key: 'washQueue',
      label: t('linePage.status.washQueue'),
      value: total('washQueue'),
      to: `${workshopLinePath(line.id, 'wash')}?tab=queue`,
    },
    {
      key: 'washing',
      label: t('linePage.status.washing'),
      value: total('washing'),
      to: workshopLinePath(line.id, 'wash'),
    },
    {
      key: 'extra',
      label: t('linePage.status.extra'),
      value: total('extra'),
      to: line.steps.find((s) => s.kind === 'work')
        ? workshopLinePath(line.id, line.steps.find((s) => s.kind === 'work')!.key)
        : workshopLinePath(line.id),
    },
    {
      key: 'drying',
      label: t('linePage.status.drying'),
      value: total('drying'),
      to: `${workshopLinePath(line.id, 'pack')}?tab=drying`,
    },
    {
      key: 'packQueue',
      label: t('linePage.status.packQueue'),
      value: total('packQueue'),
      to: packHref,
    },
    {
      key: 'packaging',
      label: t('linePage.status.packaging'),
      value: total('packaging'),
      to: workshopLinePath(line.id, 'pack'),
    },
  ];

  const inWorkshop = pipe.reduce((n, p) => n + p.value, 0);
  const dryingSorted = [...dryingItems].sort((a, b) => b.durationMinutes - a.durationMinutes);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t('linePage.status.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('linePage.status.total', { count: inWorkshop })}</p>
      </div>
      <p className="text-sm text-muted-foreground">{t('linePage.status.hint')}</p>

      {/* Telefonda 3 tadan ikki qator: bitta qatorda olti katak ustma-ust chiqardi. */}
      <ol className="grid grid-cols-3 gap-1.5 sm:flex sm:items-stretch sm:gap-0">
        {pipe.map((p, i) => (
          <li key={p.key} className="flex min-w-0 items-stretch gap-1.5 sm:flex-1 sm:items-center">
            {i ? <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/50 sm:block" aria-hidden /> : null}
            <Link
              to={p.to}
              className="flex min-w-0 flex-1 flex-col rounded-xl bg-card px-3 py-2.5 shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40"
            >
              <span className="text-2xl font-semibold tabular-nums leading-tight">{p.value}</span>
              <span className="mt-0.5 text-xs text-muted-foreground">{p.label}</span>
            </Link>
          </li>
        ))}
      </ol>

      {dryingSorted.length ? (
        <div className="space-y-2">
          <h3 className="pt-1 text-sm font-semibold">{t('linePage.status.dryingList')}</h3>
          <p className="text-sm text-muted-foreground">{t('linePage.status.dryingHint')}</p>
          <ul className="space-y-2">
            {dryingSorted.map((i) => {
              const dry = dryingState(i.washedAt, i.dryReadyAt, now);
              const place =
                placeWithArea(i.dryingLocation, i.dryingAreaName) ||
                placeWithArea(i.intakeLocation, i.intakeAreaName) ||
                null;
              return (
                <li key={i.itemId} className="rounded-xl bg-card p-3 text-sm shadow-[var(--shadow-card)]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{i.serviceName}</p>
                      <p className="text-[13px] text-muted-foreground">
                        <span className="mr-1.5 font-mono font-semibold text-foreground">{formatShortId(i.shortId)}</span>
                        <Link to={`/orders/${i.orderId}`} className="hover:underline">
                          {t('operations.orderNum', { number: i.orderNumber })}
                        </Link>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {dry ? (
                        <>
                          <p className={dry.ready ? 'font-medium text-success' : 'text-muted-foreground'}>
                            {t(dry.ready ? 'tasks.drying.ready' : 'tasks.drying.drying')}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t('tasks.drying.passed', { time: formatDurationMinutes(dry.passed, t) })}
                            {' · '}
                            {t('tasks.drying.usual', { time: formatDurationMinutes(dry.usual, t) })}
                          </p>
                        </>
                      ) : (
                        <Badge variant="muted">{t('linePage.status.dryingNoTimer')}</Badge>
                      )}
                    </div>
                  </div>
                  {place ? (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[13px]">
                      <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
                      {place}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[13px] text-muted-foreground">{t('linePage.status.dryingNoPlace')}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {rows.length ? (
        <>
          <h3 className="pt-2 text-sm font-semibold">{t('linePage.status.byKind')}</h3>
          <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('linePage.status.kind')}</TableHead>
                  {STAGES.map((s) => (
                    <TableHead key={s} className="text-right">
                      {t(`linePage.status.${s}`)}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">{t('linePage.status.rowTotal')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const sum = STAGES.reduce((n, s) => n + r[s], 0);
                  return (
                    <TableRow key={r.name}>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      {STAGES.map((s) => (
                        <TableCell key={s} className="text-right tabular-nums">
                          {r[s] || '—'}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-semibold tabular-nums">{sum}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-2 md:hidden">
            {rows.map((r) => {
              const sum = STAGES.reduce((n, s) => n + r[s], 0);
              return (
                <li key={r.name} className="rounded-xl bg-card p-3 text-sm shadow-[var(--shadow-card)]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">{r.name}</span>
                    <span className="tabular-nums text-muted-foreground">{sum}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {STAGES.filter((s) => r[s])
                      .map((s) => `${t(`linePage.status.${s}`)} ${r[s]}`)
                      .join(' · ')}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t('linePage.status.empty')}</p>
      )}
    </section>
  );
}
