import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banknote, ChevronRight, ClipboardList, Map as MapIcon, Navigation, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { queryKeys } from '@/api';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import { cn, formatMoney } from '@/lib/utils';
import { useNavigationApp } from '@/modules/companies';
import { addressText } from '@/modules/customers/address-details';
import {
  useClaimOnSite,
  useConfirmOnSiteEnRoute,
  useTasksSummary,
  type OnSiteTask,
} from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { expectedItemsText } from '@/modules/orders/utils/expected-items';
import { lowerFirst } from '@/modules/text/join-text';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero } from './_components';
import { HOME_LIST, HomeSection } from './_components/HomeSection';
import { MyResultSection } from './_components/MyResultSection';
import { TodoIcon, TodoList } from './_components/TodoList';
import { customerMapLink } from './customer-map-link';
import { onSiteDay, onSiteDue, type OnSiteVisit } from './on-site-day';

const K = 'roleHome.onSite';
/** Bosh sahifada shuncha; hammasi «Mening vazifalarim» da. */
const SHOWN = 5;
const FREE_SHOWN = 3;

function useOnSiteTasks(stage: string, limit = 50) {
  const params = { phase: 'on_site', stage, limit };
  return useQuery({
    queryKey: queryKeys.orders.myTasks(params),
    queryFn: async () => (await ordersApi.getMyDriverTasks(params)).data as unknown as OnSiteTask[],
  }).data;
}

/**
 * Joyida yuvuvchining bosh sahifasi (maket `2026-12-27-bosh-sahifalar-joyida-*`):
 * keyingi mijoz va «Yo'lga chiqdim», bugungi hamma mijoz, qo'lidagi pul, hech kim
 * olmagan vazifa. Ilgari beshta bosqich soni turardi: kimga, qachon va qayerga
 * borishi ko'rinmasdi.
 */
export function OnSiteWasherDashboard() {
  const { t } = useTranslation();
  const { formatDateTime, locale } = useFormatDate();
  const now = useNow();
  const todayKey = businessDayKey(now);
  const user = useAuthStore((s) => s.user);
  const app = useNavigationApp();
  const tasks = useTasksSummary(true).data;
  const working = useOnSiteTasks('working');
  const enRoute = useOnSiteTasks('en_route');
  const assigned = useOnSiteTasks('assigned');
  const pool = useOnSiteTasks('pool', FREE_SHOWN);
  const depart = useConfirmOnSiteEnRoute();
  const claim = useClaimOnSite();
  const [leaving, setLeaving] = useState<OnSiteTask | null>(null);
  const [taking, setTaking] = useState<OnSiteTask | null>(null);

  const loading = !tasks || !working || !enRoute || !assigned;
  const { today, next } = loading ? { today: [], next: null } : onSiteDay({ working, enRoute, assigned }, now);
  const done = tasks?.doneToday ?? 0;
  const cash = tasks?.pendingCashCount ?? 0;
  const isToday = (at: string | null) => !at || businessDayKey(at) <= todayKey;

  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });
  const all = { to: '/tasks?stage=assigned', label: t('nav.tasks'), icon: ClipboardList };
  const customer = next?.task.customer;
  const where = [customer?.fullName, addressText([customer?.address, customer?.addressDetails])].filter(Boolean).join('. ');
  const mapHref = next ? customerMapLink(customer ?? null, app) : null;
  const map = mapHref ? { href: mapHref, label: t('roleHome.driver.map'), icon: MapIcon } : undefined;
  const hero = loading
    ? { title: hello, cta: all }
    : !next
      ? { title: t(done ? `${K}.finished` : `${K}.none`), subtitle: t(`${K}.noneHint`), cta: { ...all, to: '/tasks' } }
      : next.stage === 'working'
        ? {
            title: t(`${K}.working`),
            subtitle: where,
            cta: { to: '/tasks?stage=working', label: t(`${K}.openWork`), icon: ClipboardList },
            secondaryCta: customer?.phoneNumber
              ? { href: `tel:${customer.phoneNumber}`, label: t('operatorHome.todo.call'), icon: Phone }
              : undefined,
          }
        : next.stage === 'en_route'
          ? {
              title: t(`${K}.onRoad`),
              subtitle: where,
              cta: { to: '/tasks?stage=en_route', label: t(`${K}.openWork`), icon: ClipboardList },
              secondaryCta: map,
            }
          : {
              title: next.at
                ? t(businessDayKey(next.at) < todayKey ? `${K}.missed` : `${K}.next`, {
                    when: businessDayKey(next.at) === todayKey
                      ? formatTimeOfDay(next.at, locale)
                      : lowerFirst(formatDateTime(next.at)),
                  })
                : t(`${K}.nextNoTime`),
              subtitle: where,
              // Ertangi mijozga «yo'lga chiqdim» deyish xato bosishga chaqirardi.
              cta: isToday(next.at)
                ? { onClick: () => setLeaving(next.task), label: t(`${K}.depart`), icon: Navigation }
                : all,
              secondaryCta: map,
            };
  return (
    <div className="space-y-6">
      <DashboardHero scene="heroOnSite" eyebrow={loading ? undefined : hello} sideBySide {...hero} />
      {today.length ? (
        <HomeSection
          title={t(`${K}.today`)}
          hint={t(`${K}.todayCount`, { done, left: today.length })}
          link={{ to: '/tasks?stage=assigned', label: t('nav.tasks') }}
        >
          <ul className={cn(HOME_LIST, 'divide-y divide-divider')}>
            {today.slice(0, SHOWN).map((visit) => (
              <VisitRow key={visit.task.id} visit={visit} todayKey={todayKey} />
            ))}
          </ul>
        </HomeSection>
      ) : null}
      {cash ? (
        <HomeSection title={t('roleHome.todoTitle')}>
          <TodoList
            rows={[
              {
                key: 'cash',
                icon: Banknote,
                tone: 'amber',
                title: t('roleHome.inHand', { amount: formatMoney(tasks?.pendingCashAmount ?? '0') }),
                text: t('roleHome.inHandCount', { count: cash }),
                to: '/my-cash',
                action: t('nav.myCash'),
              },
            ]}
          />
        </HomeSection>
      ) : null}
      {pool?.length ? (
        <HomeSection
          title={t(`${K}.free`)}
          hint={t(`${K}.freeHint`)}
          link={
            (tasks?.onSiteStages?.pool ?? 0) > pool.length
              ? { to: '/tasks?stage=pool', label: t(`${K}.allFree`, { count: tasks?.onSiteStages?.pool ?? 0 }) }
              : undefined
          }
        >
          <ul className={cn(HOME_LIST, 'divide-y divide-divider')}>
            {pool.map((task) => {
              const at = task.onSiteScheduledAt ?? task.pickupScheduledAt;
              const items = expectedItemsText(t, task.expectedItems);
              return (
                <li key={task.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                  <span className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
                    <TodoIcon icon={ClipboardList} tone="blue" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-semibold leading-snug">
                        {[at ? formatDateTime(at) : t(`${K}.noTime`), task.customer?.fullName].filter(Boolean).join(', ')}
                      </span>
                      <span className="mt-0.5 block break-words text-sm leading-snug text-muted-foreground">
                        {[addressText([task.customer?.address]), items].filter(Boolean).join('. ')}
                      </span>
                    </span>
                  </span>
                  <Button variant="outline" className="h-11 sm:h-10 sm:w-56" onClick={() => setTaking(task)}>
                    {t('tasks.onSite.actions.claim')}
                  </Button>
                </li>
              );
            })}
          </ul>
        </HomeSection>
      ) : null}
      <MyResultSection kind="onSite" />
      {/* Tasdiq matni vazifa kartasidagi bilan bitta: amal ham o'sha. */}
      <ConfirmDialog
        open={Boolean(leaving)}
        onOpenChange={(open) => !open && setLeaving(null)}
        title={t('tasks.confirm.enRouteTitle')}
        description={t('tasks.confirm.enRouteDesc')}
        onConfirm={() => {
          if (leaving) depart.mutate(leaving.id);
          setLeaving(null);
        }}
        isLoading={depart.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={Boolean(taking)}
        onOpenChange={(open) => !open && setTaking(null)}
        title={t('tasks.confirm.claimTitle')}
        description={t('tasks.confirm.claimDesc')}
        onConfirm={() => {
          if (taking) claim.mutate(taking.id);
          setTaking(null);
        }}
        isLoading={claim.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
    </div>
  );
}

function VisitRow({ visit: { task, stage, at }, todayKey }: { visit: OnSiteVisit; todayKey: string }) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const due = onSiteDue(task);
  const items = expectedItemsText(t, task.expectedItems) || (task.itemCount ? t(`${K}.items`, { count: task.itemCount }) : '');
  const late = stage === 'assigned' && at && businessDayKey(at) < todayKey;
  return (
    <li className="flex items-center gap-2 pr-4 sm:pr-5">
      <Link
        to={`/tasks?stage=${stage}`}
        className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4 transition-colors hover:bg-row-hover sm:items-center sm:gap-4 sm:pl-5"
      >
        <span
          className={cn(
            'w-[52px] shrink-0 break-words text-[15px] font-bold leading-snug tabular-nums sm:w-20 sm:text-base',
            late ? 'text-red-700 dark:text-red-400' : stage !== 'assigned' && 'text-primary',
          )}
        >
          {stage === 'working'
            ? t(`${K}.now`)
            : stage === 'en_route'
              ? t('tasks.onSite.stages.en_route')
              : !at
                ? '—'
                : late
                  ? formatDate(at)
                  : formatTimeOfDay(at, locale)}
        </span>
        <span className="min-w-0 flex-1 text-sm leading-snug">
          <span className="block break-words text-[15px] font-semibold">{task.customer?.fullName ?? `№\u00a0${task.orderNumber}`}</span>
          <span className="mt-0.5 block break-words text-muted-foreground">
            {[addressText([task.customer?.address, task.customer?.addressDetails]), items].filter(Boolean).join('. ')}
          </span>
          <span className="mt-0.5 block break-words">
            {[
              due === null ? t(`${K}.priceLater`) : due ? t(`${K}.pays`, { amount: formatMoney(due) }) : t(`${K}.paid`),
              task.onSiteNote ?? task.notes,
            ]
              .filter(Boolean)
              .join('. ')}
          </span>
        </span>
      </Link>
      {task.customer?.phoneNumber ? (
        <Button asChild variant="outline" size="icon" className="size-11 shrink-0">
          <a
            href={`tel:${task.customer.phoneNumber}`}
            aria-label={`${t('operatorHome.todo.call')}: ${task.customer.fullName}`}
          >
            <Phone aria-hidden />
          </a>
        </Button>
      ) : null}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground max-sm:hidden" aria-hidden />
    </li>
  );
}
