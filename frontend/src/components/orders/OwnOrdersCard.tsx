import { useState } from 'react';
import {
  CalendarClock,
  ChevronRight,
  ClockAlert,
  PackageCheck,
  Phone,
  Star,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { daysPast } from '@/modules/orders/utils/days-past';
import { cn } from '@/lib/utils';
import type { OwnOrder, OwnOrderKind, OwnOrders } from '@/modules/orders';
import { translate } from '@/i18n/translate';

const K = 'operatorHome.orders';
/** Birdan shuncha; qolgani joyida ochiladi. */
const SHOWN = 4;

const LOOK: Record<OwnOrderKind, { icon: LucideIcon; tile: string; text: string }> = {
  late: { icon: ClockAlert, tile: 'bg-red-500/10 text-red-700 dark:text-red-400', text: 'text-red-700 dark:text-red-400' },
  delivery: { icon: Truck, tile: 'bg-red-500/10 text-red-700 dark:text-red-400', text: 'text-red-700 dark:text-red-400' },
  pickup: { icon: Truck, tile: 'bg-red-500/10 text-red-700 dark:text-red-400', text: 'text-red-700 dark:text-red-400' },
  visit: { icon: ClockAlert, tile: 'bg-red-500/10 text-red-700 dark:text-red-400', text: 'text-red-700 dark:text-red-400' },
  complaint: {
    icon: Star,
    tile: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    text: 'text-amber-800 dark:text-amber-400',
  },
  unscheduled: { icon: PackageCheck, tile: 'bg-primary/10 text-primary', text: 'text-primary' },
};

/**
 * «Siz ochgan buyurtmalar» — operatorning bosh sahifasida o'z buyurtmalaridan
 * e'tibor kerak bo'lganlari (egasi, 2026-12-27, maket `2026-12-27-operator-*.png`).
 * Bo'lmasa blok ham yo'q: bo'sh karta ish bermaydi.
 */
export function OwnOrdersCard({ data }: { data: OwnOrders }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!data.total) return null;
  const rows = open ? data.items : data.items.slice(0, SHOWN);
  const rest = data.total - SHOWN;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-base font-semibold">{t(`${K}.title`)}</h2>
        <span className="text-[13px] text-muted-foreground">{t(`${K}.hint`, { count: data.total })}</span>
      </div>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        <ul className="divide-y divide-divider">
          {rows.map((order) => (
            <OwnOrderRow key={order.id} order={order} />
          ))}
        </ul>
        {rest > 0 ? (
          <button
            type="button"
            className="flex w-full items-center justify-center border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? t(`${K}.less`) : t('operatorHome.todo.more', { count: rest })}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function OwnOrderRow({ order }: { order: OwnOrder }) {
  const { t } = useTranslation();
  const look = LOOK[order.kind];
  const Icon = look.icon;
  const { title, note } = ownOrderText(order, t);
  const number = `№\u00a0${order.orderNumber}`;
  const action = ownOrderAction(order);
  const ActionIcon = action.icon;
  const label = t(action.labelKey);
  const body = (
    <>
      <ActionIcon aria-hidden />
      <span className="max-sm:sr-only">{label}</span>
    </>
  );
  const aria = `${label}: ${number}`;
  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:items-center sm:gap-3.5 sm:px-5">
      <Link to={`/orders/${order.id}`} className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-3.5">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', look.tile)}>
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-x-4 lg:flex-row lg:items-center">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug">{number}</span>
            {order.customerName ? (
              <span className="block break-words text-sm leading-snug text-muted-foreground">{order.customerName}</span>
            ) : null}
          </span>
          <span className="block min-w-0 text-sm leading-snug lg:w-72 lg:shrink-0">
            <span className={cn('block break-words font-medium', look.text)}>{title}</span>
            <span className="block break-words text-[13px] text-muted-foreground">{note}</span>
          </span>
        </span>
      </Link>
      <Button asChild variant="outline" className="shrink-0 max-sm:size-11 max-sm:p-0 sm:min-w-40">
        {action.href.startsWith('tel:') ? (
          <a href={action.href} aria-label={aria}>
            {body}
          </a>
        ) : (
          <Link to={action.href} aria-label={aria}>
            {body}
          </Link>
        )}
      </Button>
    </li>
  );
}

function ownOrderText(order: OwnOrder, t: typeof translate): { title: string; note: string } {
  if (order.kind === 'complaint') {
    return {
      title: order.rating ? t(`${K}.rated`, { rating: order.rating }) : t(`${K}.complaint`),
      note: order.reason ? t(`${K}.reason`, { reason: t(`ratingReasons.${order.reason}`) }) : t(`${K}.noReason`),
    };
  }
  if (order.kind === 'unscheduled') return { title: t(`${K}.unscheduled`), note: t(`${K}.unscheduledHint`) };
  const days = order.dueAt ? daysPast(order.dueAt) : 1;
  return {
    title: days <= 1 ? t(`${K}.${order.kind}.yesterday`) : t(`${K}.${order.kind}.days`, { count: days }),
    note: t(`${K}.now`, { status: t(`orderStatus.${order.status}`) }),
  };
}

/** Bitta tugma: kechikkanida mijozga qo'ng'iroq, raqam bo'lmasa buyurtmaning o'zi. */
function ownOrderAction(order: OwnOrder): { icon: LucideIcon; labelKey: string; href: string } {
  if (order.kind === 'complaint')
    return { icon: ChevronRight, labelKey: `${K}.see`, href: `/follow-ups/complaints?order=${order.id}` };
  if (order.kind === 'unscheduled')
    return { icon: CalendarClock, labelKey: `${K}.schedule`, href: `/ready-orders?ro-unsch-search=${order.orderNumber}` };
  return order.customerPhone
    ? { icon: Phone, labelKey: 'operatorHome.todo.call', href: `tel:${order.customerPhone}` }
    : { icon: ChevronRight, labelKey: `${K}.see`, href: `/orders/${order.id}` };
}
