import { ArrowRight, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { SceneIllustration, type SceneName } from '@/components/illustrations';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatElapsedSince } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { useWorkshopToday, workshopLinePath, type WorkshopToday } from '@/modules/item-works';
import { formatShortId, type StartGroup } from '@/modules/orders';
import { minutesSince } from '@/pages/workshop/line/work-facts';
import { START_GROUP_PARAM } from '@/pages/tasks/start-reason';
import { StartReason } from '@/pages/tasks/StartReason';
import { HomeHeading } from './HomeHeading';

const BADGE: Record<StartGroup, 'danger' | 'warning' | null> = {
  urgent: 'danger',
  overdue: 'danger',
  today: 'warning',
  later: null,
};
const HAND_TAB = { wash: 'washing', pack: 'packaging', work: 'active' } as const;
/** Rang faqat diqqat kerak bo'lgan guruhda va faqat unda buyum bor bo'lsa. */
const GROUP_TONE: Partial<Record<StartGroup, string>> = {
  urgent: 'bg-red-100 text-red-800 hover:bg-red-50',
  overdue: 'bg-amber-100 text-amber-900 hover:bg-amber-50',
};

/**
 * «Hozir nima qilaman?» — xodim bosh sahifasining birinchi bloki (maket
 * `2026-12-22-xodim-A.png`): gap, to'rt guruh soni, bitta buyum va bitta tugma.
 * Tartib va sonlar serverdan (`WorkshopTodayService`).
 */
export function WorkTodayCard({ name, scene }: { name: string; scene: SceneName }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWorkshopToday();
  const title = !data
    ? null
    : !data.first
      ? t('workToday.emptyTitle')
      : data.due
        ? t('workToday.title', { count: data.due })
        : t('workToday.nothingDue');
  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl bg-[#07323a] p-3.5 text-white dark:border dark:border-border dark:bg-card sm:p-5">
        <div className="flex items-center justify-between gap-4 px-1.5 pt-1.5">
          <div className="min-w-0">
            <p className="text-sm text-white/70">{t('workToday.hello', { name })}</p>
            {title ? <h2 className="mt-1 text-xl font-bold leading-snug tracking-tight sm:text-2xl">{title}</h2> : null}
          </div>
          <div className="-my-3 w-[190px] shrink-0 max-md:hidden lg:max-xl:hidden">
            <SceneIllustration scene={scene} blob={false} />
          </div>
        </div>
        {data ? (
          <TodayPlan data={data} />
        ) : isError ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-4 text-foreground">
            <p className="text-sm">{t('workToday.loadError')}</p>
            <Button variant="outline" onClick={() => void refetch()}>
              {t('readiness.retry')}
            </Button>
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-card p-4 text-foreground">
            <LoadingState kind="data" />
          </div>
        )}
      </section>
      {data?.hand.first ? <HandCard hand={data.hand} /> : null}
    </div>
  );
}

function TodayPlan({ data }: { data: WorkshopToday }) {
  const { t } = useTranslation();
  const { first, groups } = data;
  if (!first) return <p className="mt-2 px-1.5 pb-2 text-sm text-white/80">{t('workToday.emptyHint')}</p>;
  const badge = BADGE[first.start.group];
  const facts = [first.customerName, first.area ? `${first.area} m²` : null].filter(Boolean).join(', ');
  return (
    <>
      <ul className="mt-4 grid grid-cols-4 gap-1.5 sm:gap-2">
        {groups.map(({ group, count, places: [place] }) => {
          const tile = cn(
            'flex h-full flex-col items-center rounded-lg px-1 py-2 text-center transition-colors',
            (count && GROUP_TONE[group]) || 'bg-white/10 text-white/85',
            place && !(count && GROUP_TONE[group]) && 'hover:bg-white/15',
          );
          const body = (
            <>
              <span className="text-xl font-bold leading-tight tabular-nums">{count}</span>
              <span className="mt-0.5 text-[11px] font-medium leading-tight sm:text-xs">{t(`workToday.group.${group}`)}</span>
            </>
          );
          return (
            <li key={group}>
              {place ? (
                <Link to={`${workshopLinePath(place.lineId, place.stepKey)}?${START_GROUP_PARAM}=${group}`} className={tile}>
                  {body}
                </Link>
              ) : (
                // Bo'sh guruh ham turadi: katak paydo bo'lib-yo'qolmasin.
                <div className={tile}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 rounded-xl bg-card p-3.5 text-foreground dark:bg-muted/40 sm:p-4">
        <div className="flex items-center gap-3.5">
          <ServiceArt flat name={first.kindName} kind={first.itemKind} size={60} />
          <div className="min-w-0 flex-1">
            {badge ? (
              <Badge variant={badge} className="mb-1">
                {t(`workToday.badge.${first.start.group}`)}
              </Badge>
            ) : null}
            <p className="text-lg font-semibold leading-snug">
              {first.kindName} {formatShortId(first.shortId)}
            </p>
            {facts ? <p className="break-words text-sm text-muted-foreground">{facts}</p> : null}
          </div>
        </div>
        <div className="mt-3">
          <StartReason start={first.start} />
        </div>
        <Button asChild size="lg" className="mt-3.5 w-full">
          <Link to={workshopLinePath(first.lineId, first.stepKey)}>
            {t(`workToday.go.${first.job}`, { name: first.workName ?? '' })}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
    </>
  );
}

function HandCard({ hand }: { hand: WorkshopToday['hand'] }) {
  const { t } = useTranslation();
  const first = hand.first!;
  const doing = t(`workToday.doing.${first.job}`, { name: first.workName ?? '' });
  const since = first.since ? formatElapsedSince(minutesSince(first.since), t) : null;
  return (
    <section className="space-y-2.5">
      <HomeHeading>{t('workToday.hand')}</HomeHeading>
      <Link
        to={`${workshopLinePath(first.lineId, first.stepKey)}?tab=${HAND_TAB[first.job]}`}
        className="flex items-center gap-3 rounded-xl bg-card px-4 py-3 shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40"
      >
        <ServiceArt flat name={first.kindName} kind={first.itemKind} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">
            {first.kindName} {formatShortId(first.shortId)}
            {hand.count > 1 ? ` ${t('workToday.handMore', { count: hand.count - 1 })}` : ''}
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {since ? t('workToday.doingSince', { doing, since }) : doing}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </section>
  );
}
