import { useState, type ReactNode } from 'react';
import { Check, ChevronRight, Droplets, Package, PackageCheck, Shirt, TriangleAlert, Wind, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { UserAvatar } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLabels, useTranslation } from '@/i18n';
import { formatDateTimeShort } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { ABOUT_STEP, workshopLinePath } from '@/modules/item-works';
import type { MyWorkshop, MyWorkshopLine, MyWorkshopOrder } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { HomeHeading } from './HomeHeading';
import { lineTiles, lineWarnings, orderTiles, type LineTile } from './worker-home';

const CARD = 'rounded-xl bg-card shadow-[var(--shadow-card)]';
const TILE_ICON: Record<LineTile['key'], LucideIcon> = {
  washQueue: Droplets,
  washing: Droplets,
  drying: Wind,
  extra: Shirt,
  packQueue: Package,
  packaging: Package,
  ready: PackageCheck,
};
const ORDERS_SHOWN = 3;
const TEAM_SHOWN = 5;
const MORE_STEP = 10;

/** Xodim ishlaydigan bo'limlar: rahbar doskasidagi sonlar, o'z ishi ko'k ramkada. */
export function MyLineCards({ lines }: { lines: MyWorkshopLine[] }) {
  const { t } = useTranslation();
  const marked = lines.filter((l) => l.mine.length);
  return (
    <>
      {lines.map((line) => (
        <section key={line.id} className="space-y-2.5">
          <HomeHeading link={{ to: workshopLinePath(line.id), label: t('workerHome.openLine') }}>{lineTitle(line, t)}</HomeHeading>
          <LineCard line={line} legend={line.id === marked.at(-1)?.id} />
        </section>
      ))}
    </>
  );
}

const lineTitle = (line: MyWorkshopLine, t: (key: string, params?: Record<string, string>) => string) =>
  line.name ? t('workerHome.lineNow', { name: line.name }) : t(line.id === 'none' ? 'workerHome.noLineNow' : 'workerHome.workshopNow');

function LineCard({ line, legend }: { line: MyWorkshopLine; legend: boolean }) {
  const { t } = useTranslation();
  const warnings = lineWarnings(line, t);
  return (
    <div className={cn(CARD, 'p-3 sm:p-4')}>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
        {lineTiles(line, t).map((tile) => (
          <li key={tile.key}>
            <Tile tile={tile} />
          </li>
        ))}
      </ul>
      {warnings.length ? (
        <p className="mt-3 flex items-start gap-2.5 border-t border-divider px-1 pt-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          <span>{warnings.map((w) => `${w.replace(/\.$/, '')}.`).join(' ')}</span>
        </p>
      ) : null}
      {legend ? (
        <p className="mt-2.5 flex items-center gap-2 px-1 text-sm text-muted-foreground">
          <span className="size-3.5 shrink-0 rounded border-2 border-blue-600 dark:border-blue-400" aria-hidden />
          {t('workerHome.legend')}
        </p>
      ) : null}
      <Link
        to={workshopLinePath(line.id, ABOUT_STEP)}
        className="tap mt-3 flex items-center justify-between gap-3 border-t border-divider px-1 pt-3 text-sm font-medium hover:underline"
      >
        {t('workerHome.about')}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </div>
  );
}

function Tile({ tile }: { tile: LineTile }) {
  const Icon = TILE_ICON[tile.key];
  const ready = tile.key === 'ready' && tile.count > 0;
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'text-2xl font-bold leading-tight tabular-nums',
            tile.late && 'text-amber-700 dark:text-amber-400',
            ready && 'text-emerald-800 dark:text-emerald-400',
          )}
        >
          {tile.count}
        </span>
        <Icon className={cn('size-4 shrink-0 text-muted-foreground', ready && 'text-emerald-800 dark:text-emerald-400')} aria-hidden />
      </span>
      <span className="mt-0.5 block text-sm font-semibold leading-snug">{tile.label}</span>
      {tile.sub ? (
        <span className={cn('mt-0.5 block text-[13px] leading-snug text-muted-foreground', tile.late && 'font-semibold text-amber-800 dark:text-amber-300')}>
          {tile.sub}
        </span>
      ) : null}
    </>
  );
  const box = cn('block h-full rounded-lg border-2 px-3 py-2.5', tile.mine ? 'border-blue-600 dark:border-blue-400' : 'border-transparent bg-muted/60');
  return tile.to ? (
    <Link to={tile.to} className={cn(box, 'transition-colors hover:bg-muted')}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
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

/** Shu bo'limlarda buyumi bor buyurtmalar: qaysi buyumi tayyor, qaysi biri shu xodimni kutyapti. */
export function MyOrdersCard({ orders }: { orders: MyWorkshop['orders'] }) {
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
                <OrderRow order={order} />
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

function OrderRow({ order }: { order: MyWorkshopOrder }) {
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
        {orderTiles(order.items, statusLabel, t).map(({ key, item, count, label }) => (
          <span key={key} className="flex min-w-0 flex-col items-center text-center sm:w-20">
            <span
              className={cn(
                'relative rounded-md',
                item.mine && 'ring-2 ring-blue-600 ring-offset-2 ring-offset-card dark:ring-blue-400',
              )}
            >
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
                item.mine && 'font-semibold text-blue-800 dark:text-blue-300',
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
export function TeamNowCard({ team, showLine }: { team: MyWorkshop['team']; showLine: boolean }) {
  const { t } = useTranslation();
  const { shown, button } = useMore(team, TEAM_SHOWN);
  if (!team.length) return null;
  return (
    <section className="space-y-2.5">
      <HomeHeading>{t('linePage.whoDoesWhat')}</HomeHeading>
      <div className={cn(CARD, 'overflow-hidden')}>
        <ul className="divide-y divide-divider">
          {shown.map(({ id, name, avatarUrl, doing }) => (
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
                        showLine ? doing.lineName : null,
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
