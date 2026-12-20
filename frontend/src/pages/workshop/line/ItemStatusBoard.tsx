import { ChevronRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { workshopLinePath, type WorkshopLineView } from '@/modules/item-works';
import type { ItemStep, WorkshopReport } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { placeWithArea } from '@/modules/orders/utils/physical-locations';
import { dryingState } from '@/pages/tasks/drying-state';

type StageKey = 'washQueue' | 'washing' | 'drying' | 'extra' | 'packQueue' | 'packaging';

// Quritish ishdan OLDIN: ho'l parda dazmollanmaydi (egasi, 2026-12-20).
const STAGES: StageKey[] = ['washQueue', 'washing', 'drying', 'extra', 'packQueue', 'packaging'];

const STEPS: Record<StageKey, ItemStep[]> = {
  washQueue: ['wash_queue'],
  washing: ['washing'],
  extra: ['before_work', 'after_work'],
  drying: ['drying'],
  packQueue: ['pack_queue'],
  packaging: ['packaging'],
};

const DRYING_LIST = 'drying-list';

const countOf = (steps: Partial<Record<ItemStep, number>>, stage: StageKey) =>
  STEPS[stage].reduce((n, step) => n + (steps[step] ?? 0), 0);

/**
 * Bo'limdagi buyumlarning joriy holati — ofis «Asosiy» doskasi.
 * Son va bosqich — serverdan (`steps`, `byKind`): bu yerda qayta hisoblanganda
 * xodimi yo'q yoki 50 tadan keyingi buyum tushib qolardi (egasi, 2026-12-20).
 */
export function ItemStatusBoard({ line, board }: { line: WorkshopLineView; board: WorkshopReport }) {
  const { t } = useTranslation();
  const now = Date.now();
  const rows = board.byKind.map((k) => ({
    name: k.name,
    ...(Object.fromEntries(STAGES.map((s) => [s, countOf(k.steps, s)])) as Record<StageKey, number>),
  }));
  const total = (stage: StageKey) => countOf(board.steps, stage);
  const packHref = `${workshopLinePath(line.id, 'pack')}?tab=queue`;

  const dryingSorted = [...board.queues.drying].sort((a, b) => b.durationMinutes - a.durationMinutes);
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
      key: 'drying',
      label: t('linePage.status.drying'),
      value: total('drying'),
      // Son — hamma quriyotgan: gilam qadoqlashga, parda dazmolga boradi. Ikkovi
      // ham shu sahifadagi ro'yxatda; qadoqlash sahifasida faqat o'ziniki.
      to: `#${DRYING_LIST}`,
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
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t('linePage.status.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('linePage.status.total', { count: inWorkshop })}</p>
      </div>
      <p className="text-sm text-muted-foreground">{t('linePage.status.hint')}</p>

      {/* Tor ekranda 3 tadan ikki qator: bitta qatorda olti katak ustma-ust chiqardi. */}
      <ol className="grid grid-cols-3 gap-1.5 xl:flex xl:items-stretch xl:gap-0">
        {pipe.map((p, i) => (
          <li key={p.key} className="flex min-w-0 items-stretch gap-1.5 xl:flex-1 xl:items-center">
            {i ? <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/50 xl:block" aria-hidden /> : null}
            <Link
              to={p.to}
              onClick={
                p.key === 'drying'
                  ? (e) => {
                      e.preventDefault();
                      document.getElementById(DRYING_LIST)?.scrollIntoView({ behavior: 'smooth' });
                    }
                  : undefined
              }
              className="flex min-w-0 flex-1 flex-col rounded-xl bg-card px-2 py-2.5 shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40 sm:px-3"
            >
              <span className="text-2xl font-semibold tabular-nums leading-tight">{p.value}</span>
              <span className="mt-0.5 break-words text-[11px] text-muted-foreground sm:text-xs">{p.label}</span>
            </Link>
          </li>
        ))}
      </ol>

      {dryingSorted.length ? (
        <div id={DRYING_LIST} className="scroll-mt-20 space-y-2">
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
                      <p className="text-[13px] text-muted-foreground">
                        {t('tasks.dryness.next', { name: (i.nextWork ?? t('washLines.job.pack')).toLowerCase() })}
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
