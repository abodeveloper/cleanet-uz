import { PayReceiptTodo } from './_components/PayReceiptTodo';
import { Archive, ArrowRight, CalendarCheck, CalendarClock, ChevronRight, ClockAlert, Droplets, Hand, Inbox, Package, PackageOpen, Shirt, Split, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { HOME_CARDS, HomeCard, type HomeCardTone } from '@/components/common/HomeCard';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button, buttonVariants } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatElapsedSince } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { useActionAccess } from '@/modules/companies';
import { useWorkshopToday, workshopLinePath, type WorkshopToday } from '@/modules/item-works';
import { useMyWorkshop, type MyWorkshopLine } from '@/modules/operations';
import { formatShortId, useIntakeCount, useOperatorReadyCounts, useWarehouseCounts, type StartGroup } from '@/modules/orders';
import { START_GROUP_PARAM } from '@/pages/tasks/start-reason';
import { StartReason } from '@/pages/tasks/StartReason';
import { lineTodo } from '@/pages/workshop/line/worker-line';
import { minutesSince } from '@/pages/workshop/line/work-facts';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero } from './_components';
import { HOME_LIST, HomeSection } from './_components/HomeSection';
import { MyResultSection } from './_components/MyResultSection';
import { TodoIcon, TodoList, type TodoRow } from './_components/TodoList';

const HAND_TAB = { wash: 'washing', pack: 'active', work: 'active' } as const;
const JOB_ICON = { wash: Droplets, pack: Package, work: Shirt } as const;
const GROUP_LOOK: Record<StartGroup, { icon: typeof Zap; tone: HomeCardTone }> = {
  urgent: { icon: Zap, tone: 'red' },
  overdue: { icon: ClockAlert, tone: 'red' },
  today: { icon: CalendarCheck, tone: 'amber' },
  later: { icon: CalendarClock, tone: 'blue' },
};

/**
 * Tsex xodimining bosh sahifasi — lavozimdan qat'i nazar bitta va faqat O'ZI
 * haqida: nimani boshlash, qo'lidagi, bo'limlarida uni nima kutyapti, natijasi.
 * Bo'lim holati va hamkasblar bu yerda emas — bo'limning «Asosiy»sida
 * (`WorkerOverview`; egasi, 2026-12-23). Ko'rinishi boshqa rollar bilan bir xil,
 * bitta ustun: ikki ustun va o'z rangidagi karta chalg'itardi (2026-12-27, maket
 * `2026-12-27-bosh-sahifalar-tsex-xodimi-*`). Tartib va sonlar serverdan.
 */
export function WorkshopWorkerDashboard({ job }: { job: 'wash' | 'pack' | 'work' }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const today = useWorkshopToday();
  const mine = useMyWorkshop();
  const { data } = today;
  const first = data?.first;
  const hand = data?.hand.first;

  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });
  const hero = !data
    ? { title: hello, subtitle: today.isError ? t('workToday.loadError') : undefined }
    : !first
      ? { title: t('workToday.emptyTitle'), subtitle: t('workToday.emptyHint') }
      : {
          title: data.due ? t('workToday.title', { count: data.due }) : t('workToday.nothingDue'),
          subtitle: t('roleHome.worker.startWith', { item: `${first.kindName} ${formatShortId(first.shortId)}` }),
          cta: {
            to: workshopLinePath(first.lineId, first.stepKey),
            label: t(`workToday.go.${first.job}`, { name: first.workName ?? '' }),
            icon: JOB_ICON[first.job],
          },
          secondaryCta: hand
            ? {
                to: `${workshopLinePath(hand.lineId, hand.stepKey)}?tab=${HAND_TAB[hand.job]}`,
                label: t('linePage.hand'),
                icon: Hand,
              }
            : undefined,
        };
  return (
    <div className="space-y-6">
      <DashboardHero
        scene={job === 'wash' ? 'heroWasher' : 'heroPackager'}
        eyebrow={data ? hello : undefined}
        sideBySide
        {...hero}
      />
      {today.isError && !data ? <Retry text={t('workToday.loadError')} onRetry={() => void today.refetch()} /> : null}
      {data && first ? <StartNow data={data} /> : null}
      {hand && data ? <InHand hand={data.hand} /> : null}
      {mine.data ? (
        <MyLines lines={mine.data.lines} />
      ) : mine.isError ? (
        <Retry text={t('workerHome.loadError')} onRetry={() => void mine.refetch()} />
      ) : (
        <LoadingState kind="data" />
      )}
      <PayReceiptTodo />
      <WaitingActions />
      <MyResultSection kind={job} />
    </div>
  );
}

function Retry({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={cn(HOME_LIST, 'flex flex-wrap items-center justify-between gap-3 p-4')}>
      <p className="text-sm">{text}</p>
      <Button variant="outline" onClick={onRetry}>
        {t('readiness.retry')}
      </Button>
    </div>
  );
}

function StartNow({ data }: { data: WorkshopToday }) {
  const { t } = useTranslation();
  const first = data.first!;
  const facts = [first.customerName, first.area ? `${first.area} m²` : null].filter(Boolean).join(', ');
  return (
    <>
      <HomeSection title={t('roleHome.worker.queue')}>
        <div className={HOME_CARDS}>
          {data.groups.map(({ group, count, places: [place] }) => {
            const look = GROUP_LOOK[group];
            const hot = Boolean(count) && (group === 'urgent' || group === 'overdue');
            return (
              <HomeCard
                key={group}
                label={t(`workToday.group.${group}`)}
                value={count}
                note={t(count ? `roleHome.worker.group.${group}` : 'operatorHome.other.none')}
                icon={look.icon}
                tone={count ? look.tone : 'none'}
                noteTone={hot ? 'red' : 'none'}
                to={place ? `${workshopLinePath(place.lineId, place.stepKey)}?${START_GROUP_PARAM}=${group}` : undefined}
              />
            );
          })}
        </div>
      </HomeSection>
      <HomeSection title={t('roleHome.worker.first')}>
        <Link
          to={workshopLinePath(first.lineId, first.stepKey)}
          className={cn(HOME_LIST, 'flex items-center gap-3 px-4 py-3.5 card-hover sm:gap-3.5 sm:px-5')}
        >
          <ServiceArt flat name={first.kindName} kind={first.itemKind} size={48} />
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold leading-snug">
              {first.kindName} {formatShortId(first.shortId)}
            </span>
            {facts ? <span className="block break-words text-sm text-muted-foreground">{facts}</span> : null}
            <span className="mt-1.5 block">
              <StartReason start={first.start} />
            </span>
          </span>
          <span className={cn(buttonVariants({ variant: 'outline' }), 'w-56 shrink-0 max-md:hidden')}>
            <span className="truncate">{t(`workToday.go.${first.job}`, { name: first.workName ?? '' })}</span>
            <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground md:hidden" aria-hidden />
        </Link>
      </HomeSection>
    </>
  );
}

function InHand({ hand }: { hand: WorkshopToday['hand'] }) {
  const { t } = useTranslation();
  const first = hand.first!;
  const doing = t(`workToday.doing.${first.job}`, { name: first.workName ?? '' });
  const since = first.since ? formatElapsedSince(minutesSince(first.since), t) : null;
  return (
    <HomeSection title={t('workToday.hand')} hint={t('linePage.status.pieces', { count: hand.count })}>
      <Link
        to={`${workshopLinePath(first.lineId, first.stepKey)}?tab=${HAND_TAB[first.job]}`}
        className={cn(HOME_LIST, 'flex items-center gap-3 px-4 py-3.5 card-hover sm:gap-3.5 sm:px-5')}
      >
        <ServiceArt flat name={first.kindName} kind={first.itemKind} size={48} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-semibold leading-snug">
            {first.kindName} {formatShortId(first.shortId)}
            {hand.count > 1 ? ` ${t('workToday.handMore', { count: hand.count - 1 })}` : ''}
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {since ? t('workToday.doingSince', { doing, since }) : doing}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </HomeSection>
  );
}

/** Har bo'lim bitta qator: uni shu yerda nima kutyapti. Bosilsa bo'limning «Asosiy»si. */
function MyLines({ lines }: { lines: MyWorkshopLine[] }) {
  const { t } = useTranslation();
  if (!lines.length) return null;
  return (
    <HomeSection title={t(lines.length > 1 ? 'workerHome.lines' : 'workerHome.line')}>
      <ul className={cn(HOME_LIST, 'divide-y divide-divider')}>
        {lines.map((line) => (
          <li key={line.id}>
            <Link to={workshopLinePath(line.id)} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-row-hover sm:px-5">
              <TodoIcon icon={Split} tone="none" />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold leading-snug">
                  {line.name ?? t(line.id === 'none' ? 'operations.workshop.lineNone' : 'nav.workshopWhole')}
                </span>
                <span className="mt-0.5 block text-sm">{lineTodo(line.todo, t)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

/** Qabul, ombor va tsexdan berish — ruxsati bor xodimda, qo'l tegishi kutilayotgan ish. */
function WaitingActions() {
  const { t } = useTranslation();
  const { canIntake, canAccessWarehouse, canDispatch } = useActionAccess();
  const intake = useIntakeCount(canIntake).data?.count ?? 0;
  const storage = useWarehouseCounts({ status: 'pending_storage' }, canAccessWarehouse).data?.total ?? 0;
  const dispatch = useOperatorReadyCounts(canDispatch).data?.dispatch ?? 0;
  if (!canIntake && !canAccessWarehouse && !canDispatch) return null;
  const rows: TodoRow[] = [
    { key: 'intake', count: intake, icon: Inbox, to: '/intake', action: t('nav.intake') },
    { key: 'storage', count: storage, icon: Archive, to: '/warehouse', action: t('nav.warehouse') },
    { key: 'dispatch', count: dispatch, icon: PackageOpen, to: '/dispatch', action: t('nav.dispatch') },
  ]
    .filter((r) => r.count)
    .map(({ count, ...r }) => ({
      ...r,
      tone: 'amber' as const,
      title: t(`roleHome.worker.${r.key}.title`, { count }),
      text: t(`roleHome.worker.${r.key}.text`),
    }));
  return (
    <HomeSection title={t('roleHome.todoTitle')}>
      <TodoList rows={rows} clear={rows.length ? null : t('roleHome.worker.waitingNone')} />
    </HomeSection>
  );
}
