import { ChevronRight, Droplets, Package, Shirt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatElapsedSince } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { useWorkshopToday, workshopLinePath, type WorkshopToday } from '@/modules/item-works';
import { formatShortId, type StartGroup } from '@/modules/orders';
import { minutesSince } from '@/pages/workshop/line/work-facts';
import { START_GROUP_PARAM } from '@/pages/tasks/start-reason';

const BADGE: Record<StartGroup, 'danger' | 'warning' | null> = {
  urgent: 'danger',
  overdue: 'danger',
  today: 'warning',
  later: null,
};
const HAND_TAB = { wash: 'washing', pack: 'packaging', work: 'active' } as const;
const HAND_ICON = { wash: Droplets, pack: Package, work: Shirt } as const;

/**
 * «Hozir nima qilaman?» — xodimning bosh sahifasidagi asosiy blok (maket
 * `2026-12-22-tsex-vaqtida.html`). Avval gap, keyin bitta buyum va bitta tugma,
 * ostida guruhlar soni. Tartib va sonlar serverdan (`WorkshopTodayService`).
 */
export function WorkTodayCard() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWorkshopToday();
  if (isError && !data) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">{t('workToday.loadError')}</p>
          <Button variant="outline" onClick={() => void refetch()}>
            {t('readiness.retry')}
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (!data) return <LoadingState kind="data" />;
  return (
    <div className="space-y-3">
      <TodayPlan data={data} />
      {data.hand.first ? <HandRow hand={data.hand} /> : null}
    </div>
  );
}

function TodayPlan({ data }: { data: WorkshopToday }) {
  const { t } = useTranslation();
  const { first, due, groups, lineName } = data;
  const kind = first ? lowerFirst(first.kindName) : '';
  const jobs = new Set(groups.flatMap((g) => g.places.map((p) => p.stepKey)));
  const jobName = (p: { job: 'wash' | 'pack' | 'work'; workName: string | null }) =>
    p.workName ?? t(`tasks.path.${p.job}`);
  const badge = first ? BADGE[first.start.group] : null;
  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        <div className="space-y-4 p-4 sm:p-5">
          <div>
            <h3 className="text-lg font-semibold leading-snug">
              {!first
                ? t('workToday.emptyTitle')
                : due
                  ? t(lineName ? 'workToday.title' : 'workToday.titleLines', { count: due })
                  : t('workToday.nothingDue')}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {first ? t(`workToday.from.${first.start.group}`, { kind, Kind: first.kindName }) : t('workToday.emptyHint')}
            </p>
          </div>
          {first ? (
            <>
              <div className="flex items-center gap-3">
                <ServiceArt flat name={first.kindName} kind={first.itemKind} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">
                    {first.kindName} {formatShortId(first.shortId)}
                  </p>
                  {first.customerName ? (
                    <p className="mt-0.5 break-words text-sm text-muted-foreground">
                      {t('workToday.customer', { name: first.customerName })}
                    </p>
                  ) : null}
                  {jobs.size > 1 ? (
                    <p className="mt-0.5 text-sm text-muted-foreground">{t('workToday.job', { name: jobName(first) })}</p>
                  ) : null}
                </div>
                {badge ? (
                  <Badge variant={badge} className="shrink-0">
                    {t(`workToday.badge.${first.start.group}`)}
                  </Badge>
                ) : null}
              </div>
              <Button asChild className="w-full sm:w-auto">
                <Link to={workshopLinePath(first.lineId, first.stepKey)}>{t('workToday.open', { kind })}</Link>
              </Button>
            </>
          ) : null}
        </div>
        {first ? (
          <ul className="divide-y divide-border/60 border-t border-border/60">
            {groups.map(({ group, count, places }) => {
              const [place] = places;
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    {t(`tasks.start.group.${group}`)}
                    {places.length > 1 ? (
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {byJob(places, jobName)
                          .map(([name, n]) => t('workToday.place', { name, count: n }))
                          .join(', ')}
                      </span>
                    ) : null}
                  </span>
                  <span className="font-semibold tabular-nums">{count}</span>
                </>
              );
              const row = cn('flex min-h-12 items-center gap-3 px-4 py-2.5 sm:px-5', (group === 'later' || !count) && 'text-muted-foreground');
              return (
                <li key={group}>
                  {place ? (
                    <Link
                      to={`${workshopLinePath(place.lineId, place.stepKey)}?${START_GROUP_PARAM}=${group}`}
                      className={cn(row, 'transition-colors hover:bg-muted/40')}
                    >
                      {body}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  ) : (
                    // Bo'sh guruh ham turadi: qator paydo bo'lib-yo'qolmasin.
                    <div className={cn(row, 'pr-11 sm:pr-12')}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

function HandRow({ hand }: { hand: WorkshopToday['hand'] }) {
  const { t } = useTranslation();
  const first = hand.first!;
  const Icon = HAND_ICON[first.job];
  const doing = first.job === 'work' ? t('workToday.doingWork', { name: first.workName ?? '' }) : t(`workToday.doing.${first.job}`);
  const since = first.since ? formatElapsedSince(minutesSince(first.since), t) : null;
  return (
    <Card>
      <Link
        to={`${workshopLinePath(first.lineId, first.stepKey)}?tab=${HAND_TAB[first.job]}`}
        className="flex items-center gap-3 rounded-[inherit] px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">
            {hand.count === 1
              ? t('workToday.handOne', { kind: lowerFirst(first.kindName) })
              : t('workToday.handMany', { count: hand.count })}
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{[doing, since].filter(Boolean).join(', ')}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </Card>
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1);

/** Bir ish ikki bo'limda bo'lsa — bitta qator: «Yuvish 3 ta». */
function byJob<P extends { count: number; job: 'wash' | 'pack' | 'work'; workName: string | null }>(
  places: P[],
  name: (place: P) => string,
): [string, number][] {
  const sums = new Map<string, number>();
  for (const p of places) sums.set(name(p), (sums.get(name(p)) ?? 0) + p.count);
  return [...sums];
}
