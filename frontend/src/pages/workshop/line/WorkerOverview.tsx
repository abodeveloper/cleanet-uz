import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Droplets, Package, Shirt, Wind, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, InfoCallout, LoadingState, UserAvatar } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLabels, useTranslation } from '@/i18n';
import { formatDateTimeShort } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { useMyWorkshop, type MyWorkshopOrder } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { HomeHeading } from '@/pages/dashboard/_components/HomeHeading';
import { lineStages, lineTeam, lineWarnings, orderTiles, type LineMate, type StageCard } from './worker-line';

const CARD = 'rounded-xl bg-card shadow-[var(--shadow-card)]';
const STAGE_ICON: Record<StageCard['icon'], LucideIcon> = { wash: Droplets, dry: Wind, work: Shirt, pack: Package };
const ORDERS_SHOWN = 3;
const TEAM_SHOWN = 5;
const MORE_STEP = 10;

/**
 * Bo'limning «Asosiy» sahifasi xodim uchun (egasi, 2026-12-23): bosqichlar, yaqin
 * muddatli buyurtmalar va kim nima qilyapti — faqat shu bo'limniki. Ilgari
 * hammasi bosh sahifada edi va o'z ishi bilan aralashib ketardi.
 */
export function WorkerOverview({ lineId }: { lineId: string }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useMyWorkshop();
  if (isError && !data) {
    return <EmptyState title={t('workerHome.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState kind="data" />;
  const line = data.lines.find((l) => l.id === lineId);
  if (!line) return <EmptyState title={t('linePage.status.empty')} />;
  const warnings = lineWarnings(line, t);
  const stages = lineStages(line, t);
  const team = lineTeam(data.team, lineId);
  return (
    <>
      {warnings.length ? <InfoCallout tone="warning">{warnings.map((w) => `${w.replace(/\.$/, '')}.`).join(' ')}</InfoCallout> : null}
      <section className="space-y-2.5">
        <HomeHeading>{t('linePage.worker.stages')}</HomeHeading>
        <ul
          className={cn(
            'max-sm:divide-y max-sm:divide-divider max-sm:overflow-hidden max-sm:rounded-xl max-sm:bg-card max-sm:shadow-[var(--shadow-card)] sm:grid sm:grid-cols-2 sm:gap-4',
            stages.length === 3 ? 'lg:grid-cols-3' : 'xl:grid-cols-4',
          )}
        >
          {stages.map((stage) => (
            <Stage key={stage.key} stage={stage} />
          ))}
        </ul>
      </section>
      <div className={cn('grid items-start gap-6', team.length > 0 && 'lg:grid-cols-2')}>
        <Orders orders={data.orders.filter((o) => o.items.some((i) => i.lineId === lineId))} lineId={lineId} />
        {team.length ? <Team team={team} /> : null}
      </div>
    </>
  );
}

function Stage({ stage }: { stage: StageCard }) {
  const { t } = useTranslation();
  const Icon = STAGE_ICON[stage.icon];
  const amber = 'text-amber-800 dark:text-amber-300';
  return (
    <li className="flex items-start justify-between gap-3 p-4 sm:flex-col sm:items-stretch sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-card)]">
      <div className="min-w-0">
        <h4 className="flex items-center gap-2 font-semibold">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          {stage.title}
        </h4>
        <p className="mt-2 flex items-baseline gap-2 text-sm">
          <span className={cn('text-2xl font-bold leading-tight tabular-nums sm:text-3xl', stage.late && amber)}>{stage.count}</span>
          {stage.unit}
        </p>
        {stage.oldest ? <p className={cn('text-sm text-muted-foreground', stage.late && cn('font-semibold', amber))}>{stage.oldest}</p> : null}
        {stage.facts.length || stage.note ? (
          <div className="mt-2 space-y-1 text-sm text-muted-foreground sm:mt-3 sm:border-t sm:border-divider sm:pt-3">
            {stage.note ? <p>{stage.note}</p> : null}
            {stage.facts.map((fact) => (
              <p key={fact.label} className="flex gap-1.5 sm:justify-between sm:gap-3">
                {fact.label}
                <span className="shrink-0 font-semibold text-foreground tabular-nums">{fact.value}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
      {stage.to ? (
        <Button
          asChild
          variant="secondary"
          className="shrink-0 bg-primary/12 font-semibold text-emerald-900 hover:bg-primary/20 sm:mt-auto sm:w-full dark:text-emerald-200"
        >
          <Link to={stage.to} aria-label={`${stage.title}: ${t('workerHome.openLine')}`}>
            {t('workerHome.openLine')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ) : stage.mine ? null : (
        <p className="text-sm text-muted-foreground max-sm:hidden sm:mt-auto sm:py-2">{t('linePage.worker.notMine')}</p>
      )}
    </li>
  );
}

/** «Yana N ta» — ro'yxat shu yerda ochiladi: boshqa sahifadagi son bilan adashmasin. */
function useMore<R>(rows: R[], first: number): { shown: R[]; button: ReactNode } {
  const { t } = useTranslation();
  const [extra, setExtra] = useState(0);
  const shown = rows.slice(0, first + extra);
  const left = rows.length - shown.length;
  return {
    shown,
    button: left ? (
      <div className="border-t border-divider p-2">
        <Button variant="ghost" className="w-full" onClick={() => setExtra(extra + MORE_STEP)}>
          {t('workerHome.more', { count: left })}
        </Button>
      </div>
    ) : null,
  };
}

/** Shu bo'limda buyumi bor buyurtmalar: qaysi buyumi tayyor, qaysi biri shu xodimni kutyapti. */
function Orders({ orders, lineId }: { orders: MyWorkshopOrder[]; lineId: string }) {
  const { t } = useTranslation();
  const { shown, button } = useMore(orders, ORDERS_SHOWN);
  return (
    <section className="space-y-2.5">
      <HomeHeading aside={orders.length ? t('workerHome.ordersTotal', { count: orders.length }) : null}>{t('workerHome.orders')}</HomeHeading>
      <div className={cn(CARD, 'overflow-hidden')}>
        {shown.length ? (
          <ul className="divide-y divide-divider">
            {shown.map((order) => (
              <li key={order.orderId}>
                <OrderRow order={order} lineId={lineId} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-sm text-muted-foreground">{t('workerHome.ordersEmpty')}</p>
        )}
        {button}
      </div>
    </section>
  );
}

function OrderRow({ order, lineId }: { order: MyWorkshopOrder; lineId: string }) {
  const { t, locale } = useTranslation();
  const { orderStatus } = useLabels();
  const statusLabel = (s: string) => orderStatus[s as keyof typeof orderStatus] ?? s;
  const when = order.deadlineAt ? formatDateTimeShort(order.deadlineAt, locale) : null;
  const total = order.items.length;
  return (
    <Link to={`/orders/${order.orderId}`} className="block p-4 transition-colors hover:bg-muted/40">
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-2 font-semibold">
          № {order.orderNumber}
          {order.isUrgent ? <Badge variant="danger">{t('workToday.badge.urgent')}</Badge> : null}
        </span>
        <span
          className={cn(
            'text-sm font-semibold',
            !when && 'font-normal text-muted-foreground',
            (order.urgency === 'overdue' || order.urgency === 'today') && 'text-red-700 dark:text-red-400',
          )}
        >
          {!when ? t('workerHome.noDeadline') : order.urgency === 'overdue' ? t('workerHome.overdue', { when }) : when}
        </span>
      </span>
      <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted-foreground">
        <span className="break-words">{order.customerName}</span>
        <span>{order.ready ? t('workerHome.ready', { ready: order.ready, total }) : t('workerHome.readyNone', { total })}</span>
      </span>
      <span className="mt-3 grid grid-cols-4 gap-x-1.5 gap-y-4 sm:flex sm:flex-wrap sm:gap-4">
        {orderTiles(order.items, lineId, statusLabel, t).map(({ key, item, count, label }) => (
          <span key={key} className="flex min-w-0 flex-col items-center text-center sm:w-20">
            <span className="relative">
              <span className={cn('block', item.ready && 'opacity-60')}>
                <ServiceArt flat name={item.kindName} kind={item.itemKind} size={46} />
              </span>
              {item.ready ? (
                <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border-2 border-card bg-emerald-700 text-white">
                  <Check className="size-3" strokeWidth={3.5} aria-hidden />
                </span>
              ) : null}
              {count > 1 ? (
                <span className="absolute -right-2 -top-2 min-w-5 rounded-full border-2 border-card bg-foreground px-1 text-[11px] font-semibold leading-4 text-background tabular-nums">
                  {count}
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                'mt-1.5 w-full break-words text-[11px] leading-tight text-muted-foreground sm:text-xs',
                item.mine && 'font-semibold text-foreground',
              )}
            >
              {label}
            </span>
          </span>
        ))}
      </span>
    </Link>
  );
}

/** Kim nima qilyapti. Qancha vaqtdan beri ekani ATAYLAB yo'q: uni faqat rahbar ko'radi. */
function Team({ team }: { team: LineMate[] }) {
  const { t } = useTranslation();
  const { shown, button } = useMore(team, TEAM_SHOWN);
  return (
    <section className="space-y-2.5">
      <HomeHeading>{t('linePage.worker.team')}</HomeHeading>
      <div className={cn(CARD, 'overflow-hidden')}>
        <ul className="divide-y divide-divider">
          {shown.map(({ id, name, avatarUrl, doing, elsewhere }) => (
            <li key={id} className="flex items-center gap-3 px-4 py-3">
              <UserAvatar avatarUrl={avatarUrl} fullName={name} className="size-10" />
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{name}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {doing
                    ? [
                        t(`workerHome.team.${doing.job}`, {
                          item: `${doing.kindName} ${formatShortId(doing.shortId)}`,
                          work: doing.workName ?? '',
                        }),
                        doing.count > 1 ? t('workerHome.team.more', { count: doing.count - 1 }) : null,
                        elsewhere ? (doing.lineName ?? t('linePage.elsewhere').toLowerCase()) : null,
                      ]
                        .filter(Boolean)
                        .join(', ')
                    : t('workerHome.team.free')}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {button}
      </div>
    </section>
  );
}
