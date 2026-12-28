import { useState } from 'react';
import {
  CalendarClock,
  ChevronRight,
  ClockAlert,
  MessageSquareText,
  PackageCheck,
  Phone,
  ShoppingBag,
  Star,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { HOME_CARDS, HomeCard } from '@/components/common/HomeCard';
import { NewReadyDayDialog } from '@/components/orders/NewReadyDayDialog';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTranslation } from '@/i18n';
import { translate } from '@/i18n/translate';
import { cn } from '@/lib/utils';
import type { OwnOrder, OwnOrderKind, OwnOrders } from '@/modules/orders';
import { daysPast } from '@/modules/orders/utils/days-past';

const K = 'operatorHome.orders';
/** Birdan shuncha; qolgani joyida ochiladi. Telefonda qator baland — ikkita. */
const SHOWN = 4;
const SHOWN_PHONE = 2;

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

type Focus = 'late' | 'unscheduled' | 'complaint';
const LATE = new Set<OwnOrderKind>(['late', 'delivery', 'pickup', 'visit']);
const inFocus = (order: OwnOrder, focus: Focus) =>
  focus === 'late' ? LATE.has(order.kind) : focus === 'complaint' ? order.complaint : order.unscheduled;

/**
 * «Buyurtmalarim» — operator ochgan buyurtmalar: to'rtta son va e'tibor kerak
 * bo'lganlari (egasi, 2026-12-27, maket `2026-12-27-operator-2-*.png`). Karta
 * bosilsa ro'yxat O'SHALARGA qisqaradi — boshqa sahifaga olib ketmaydi: son bilan
 * ro'yxat bitta javobdan, farq qila olmaydi.
 */
export function OwnOrdersCard({
  data,
  shownAbove = [],
}: {
  data: OwnOrders | undefined;
  /** Shu sahifada yuqoriroqda turgan buyurtmalar — ro'yxatda takrorlanmaydi, sonlarda qoladi. */
  shownAbove?: string[];
}) {
  const { t } = useTranslation();
  const phone = useMediaQuery('(max-width: 639px)');
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [moving, setMoving] = useState<OwnOrder | null>(null);
  const counts = data?.counts;
  // Tanlangan karta bo'shab qolsa (oxirgisi hal bo'ldi) — hammasi.
  const active = focus && counts?.[focus] ? focus : null;
  const all = data?.items ?? [];
  const items = active
    ? all
        .filter((o) => inFocus(o, active))
        // Kechikkan buyurtma shikoyat kartasida shikoyati bilan ko'rinadi.
        .map((o) => (active === 'late' ? o : { ...o, kind: active }))
    : all.filter((o) => !shownAbove.includes(o.id));
  const total = active
    ? (counts?.[active] ?? 0)
    : (data?.total ?? 0) - (all.length - items.length);
  const shown = phone ? SHOWN_PHONE : SHOWN;
  const rows = open ? items : items.slice(0, shown);
  const rest = total - shown;
  const card = (key: Focus) => ({
    label: t(`${K}.card.${key}.title`),
    value: counts?.[key],
    note: t(counts?.[key] ? `${K}.card.${key}.some` : `${K}.card.${key}.none`),
    pressed: active === key,
    onClick: counts?.[key] ? () => setFocus(active === key ? null : key) : undefined,
  });
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-base font-semibold">{t(`${K}.title`)}</h2>
        <span className="text-[13px] text-muted-foreground max-sm:hidden">{t(`${K}.hint`)}</span>
        <Link
          to="/orders?mine=true"
          className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline max-sm:-my-3 max-sm:py-3"
        >
          {t(`${K}.all`)}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className={HOME_CARDS}>
        <HomeCard
          label={t(`${K}.card.open.title`)}
          value={counts?.open}
          note={t(`${K}.card.open.${counts?.open ? 'some' : 'none'}`)}
          icon={ShoppingBag}
          tone={counts?.open ? 'blue' : 'none'}
          to="/orders?mine=true"
        />
        <HomeCard {...card('late')} icon={ClockAlert} tone={counts?.late ? 'red' : 'none'} noteTone={counts?.late ? 'red' : 'none'} />
        <HomeCard
          {...card('unscheduled')}
          icon={PackageCheck}
          tone={counts?.unscheduled ? 'green' : 'none'}
          noteTone={counts?.unscheduled ? 'green' : 'none'}
        />
        <HomeCard
          {...card('complaint')}
          icon={Star}
          tone={counts?.complaint ? 'amber' : 'none'}
          noteTone={counts?.complaint ? 'amber' : 'none'}
        />
      </div>
      {items.length ? (
        <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
          <ul className="divide-y divide-divider">
            {rows.map((order) => (
              <OwnOrderRow key={order.id} order={order} onMove={() => setMoving(order)} />
            ))}
          </ul>
          {rest > 0 ? (
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? t(`${K}.less`) : t('operatorHome.todo.more', { count: rest })}
            </button>
          ) : null}
        </div>
      ) : null}
      {moving ? <NewReadyDayDialog order={moving} onClose={() => setMoving(null)} /> : null}
    </section>
  );
}

function OwnOrderRow({ order, onMove }: { order: OwnOrder; onMove: () => void }) {
  const { t } = useTranslation();
  const look = LOOK[order.kind];
  const Icon = look.icon;
  const { title, note } = ownOrderText(order, t);
  const number = `№\u00a0${order.orderNumber}`;
  const action = ownOrderAction(order);
  const label = t(action.labelKey);
  const body = (
    <>
      <action.icon aria-hidden />
      {label}
    </>
  );
  const main = 'max-sm:h-11 max-sm:flex-1 sm:w-56';
  return (
    <li className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-3.5 sm:px-5">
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
          <span className="block min-w-0 text-sm leading-snug lg:w-64 lg:shrink-0 xl:w-72">
            <span className={cn('block break-words font-medium', look.text)}>{title}</span>
            <span className="block break-words text-[13px] text-muted-foreground">{note}</span>
          </span>
        </span>
      </Link>
      <span className="flex shrink-0 gap-2 max-sm:pl-[3.25rem]">
        {action.href ? (
          <Button asChild variant="outline" className={main}>
            <Link to={action.href} aria-label={`${label}: ${number}`}>
              {body}
            </Link>
          </Button>
        ) : (
          <Button variant="outline" className={main} aria-label={`${label}: ${number}`} onClick={onMove}>
            {body}
          </Button>
        )}
        {order.customerPhone ? (
          <Button asChild variant="outline" size="icon" className="max-sm:size-11">
            <a href={`tel:${order.customerPhone}`} aria-label={`${t('operatorHome.todo.call')}: ${number}`}>
              <Phone aria-hidden />
            </a>
          </Button>
        ) : (
          // Telefonsiz qatorda ham tugmalar bir chiziqda tursin.
          <span className="size-10 max-sm:hidden" aria-hidden />
        )}
      </span>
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

/** Asosiy tugma: kechikkaniga yangi kun, qolgani o'z joyida hal qilinadi. */
function ownOrderAction(order: OwnOrder): { icon: LucideIcon; labelKey: string; href?: string } {
  switch (order.kind) {
    case 'late':
      return { icon: CalendarClock, labelKey: `${K}.newDay` };
    case 'complaint':
      return { icon: MessageSquareText, labelKey: `${K}.see`, href: `/follow-ups/complaints?order=${order.id}` };
    case 'unscheduled':
      return { icon: Truck, labelKey: `${K}.schedule`, href: `/ready-orders?ro-unsch-search=${order.orderNumber}` };
    default:
      return { icon: CalendarClock, labelKey: `${K}.changeTime`, href: `/orders/${order.id}` };
  }
}
