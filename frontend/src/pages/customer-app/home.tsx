import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Clock, CreditCard, Package, Phone, Plus, Star, Tag } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import {
  customerAppApi,
  type CustomerAppActiveOrder,
  type CustomerAppOverview,
} from '@/modules/customer-app';
import { overviewKey } from './orders';
import { Retry, StageBar, confirmAsk, haptic, money, useApp } from './shared';
import { Avatar, Cell, IconTile, ScreenSkeleton, Section, TILE } from './ui';

export function HomeTab() {
  const { t, locale } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toRate = data.orders.filter((o) => o.canRate);

  return (
    <div className="space-y-6">
      <Hero data={data} />
      <QuickActions data={data} />
      <AccountSection data={data} />
      {data.request ? <RequestSection request={data.request} /> : null}
      {data.active.length ? <ActiveSection orders={data.active} /> : null}
      {toRate.length ? <RateSection orders={toRate} /> : null}
      {data.orders.length === 0 && !data.request ? (
        <p className="px-8 text-center text-[15px] text-(--app-hint)">
          {t('customerApp.empty')}
        </p>
      ) : null}
    </div>
  );
}

/** Telegram profilidagidek: markazda korxona, ostida salomlashuv. */
function Hero({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  return (
    <header className="tg-in flex flex-col items-center pt-2 text-center">
      <Avatar name={data.company.name} src={mediaUrl(data.company.logoUrl)} size={84} />
      <h1 className="mt-3 text-[22px] font-semibold leading-tight">{data.company.name}</h1>
      <p className="mt-0.5 text-[15px] text-(--app-hint)">
        {t('customerApp.hello', { name: data.customer.fullName.split(' ')[0] })}
      </p>
    </header>
  );
}

/** Wallet'dagidek tez amallar — eng ko'p kerak bo'ladigan to'rttasi. */
function QuickActions({ data }: { data: CustomerAppOverview }) {
  const { t, go, webApp } = useApp();
  // Qarzli eng eski buyurtma — «To'lash» to'g'ri o'shanga olib boradi.
  const debtOrder = [...data.orders].reverse().find((o) => o.closed && o.remaining > 0);
  const actions = [
    data.ordering && !data.request
      ? { key: 'new', icon: Plus, label: t('customerApp.quick.order'), run: () => go('new') }
      : { key: 'orders', icon: Package, label: t('customerApp.quick.orders'), run: () => go('orders') },
    data.account.canPayOnline && debtOrder
      ? { key: 'pay', icon: CreditCard, label: t('customerApp.quick.pay'), run: () => go(`o/${debtOrder.orderNumber}`) }
      : null,
    { key: 'prices', icon: Tag, label: t('customerApp.quick.prices'), run: () => go('prices') },
    data.company.phone
      ? { key: 'call', icon: Phone, label: t('customerApp.quick.call'), href: `tel:${data.company.phone}` }
      : null,
  ].filter(Boolean) as {
    key: string;
    icon: typeof Plus;
    label: string;
    run?: () => void;
    href?: string;
  }[];

  return (
    <div
      className="tg-in grid gap-2"
      style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }}
    >
      {actions.map((a) => {
        const inner = (
          <>
            <a.icon className="size-6 text-(--app-accent)" strokeWidth={2} />
            <span className="text-[12px] font-medium text-(--app-accent)">{a.label}</span>
          </>
        );
        const cls =
          'tg-press flex flex-col items-center gap-1.5 rounded-xl bg-(--app-section) py-3';
        return a.href ? (
          <a key={a.key} href={a.href} className={cls} onClick={() => haptic(webApp, 'tap')}>
            {inner}
          </a>
        ) : (
          <button
            key={a.key}
            type="button"
            className={cls}
            onClick={() => {
              haptic(webApp, 'tap');
              a.run?.();
            }}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** Avval XULOSA — qarz bormi; raqamlar uning isboti. */
function AccountSection({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  const { debt, debtDue, openDue } = data.account;
  return (
    <Section
      header={t('customerApp.account.header')}
      footer={debt > 0 ? t('customerApp.account.debtHint') : undefined}
    >
      {debt > 0 ? (
        <div className="px-4 py-4">
          <p className="text-[15px] text-(--app-hint)">{t('customerApp.account.debt')}</p>
          <p className="mt-0.5 text-[34px] font-bold leading-none tracking-tight text-(--app-destructive) tabular-nums">
            {money(t, debt)}
          </p>
          {debtDue ? (
            <p className="mt-2 text-[15px]">
              {t('customerApp.account.debtDue')}: <b>{debtDue}</b>
            </p>
          ) : null}
        </div>
      ) : (
        <Cell
          before={<IconTile icon={CircleCheck} color={TILE.green} />}
          title={t('customerApp.account.noDebt')}
        />
      )}
      {openDue > 0 ? (
        <Cell
          before={<IconTile icon={Clock} color={TILE.orange} />}
          title={t('customerApp.account.openDueTitle')}
          after={<span className="font-semibold text-(--app-text) tabular-nums">{money(t, openDue)}</span>}
        />
      ) : null}
    </Section>
  );
}

/**
 * «Gilamim qayerda?» — bosh ekranning asosiy javobi. Sarlavha — holat
 * (kesilmaydi, yoniga summa qo'yilmaydi), ostida qachon tayyor, bosqich
 * chizig'i va pul — alohida qatorda.
 */
function ActiveSection({ orders }: { orders: CustomerAppActiveOrder[] }) {
  const { t, go } = useApp();
  return (
    <Section header={t('customerApp.activeTitle')}>
      {orders.map((o) => (
        <Cell
          key={o.orderNumber}
          onClick={() => go(`o/${o.orderNumber}`)}
          before={<IconTile emoji={o.emoji} size={40} />}
          title={<span className="font-medium">{o.statusTitle}</span>}
          subtitle={o.schedule ? `${o.schedule.label}: ${o.schedule.value}` : o.statusHint}
          chevron
          below={
            <div className="space-y-2 pl-[52px] pr-7">
              {o.stages.length ? <StageBar stages={o.stages} /> : null}
              <div className="flex items-baseline justify-between gap-3 text-[13px] text-(--app-hint)">
                <span>#{o.orderNumber}</span>
                {o.total > 0 && o.remaining > 0 ? (
                  <span className="whitespace-nowrap">
                    {t('customerApp.order.toPay')}:{' '}
                    <b className="text-(--app-text) tabular-nums">{money(t, o.remaining)}</b>
                  </span>
                ) : null}
              </div>
            </div>
          }
        />
      ))}
    </Section>
  );
}

function RequestSection({ request }: { request: NonNullable<CustomerAppOverview['request']> }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    if (!(await confirmAsk(webApp, t('customerApp.request.cancelConfirm')))) return;
    setBusy(true);
    try {
      await customerAppApi.cancelRequest(request.id);
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: overviewKey(locale) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section header={t('customerApp.request.header')} footer={t('customerApp.request.text')}>
      <Cell
        before={<IconTile icon={Clock} color={TILE.blue} />}
        title={t('customerApp.request.title')}
        subtitle={[
          request.createdAt,
          request.services.length ? request.services.join(', ') : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      <Cell
        title={t('customerApp.request.cancel')}
        tone="destructive"
        onClick={busy ? undefined : () => void cancel()}
      />
    </Section>
  );
}

function RateSection({ orders }: { orders: CustomerAppOverview['orders'] }) {
  const { t, go } = useApp();
  return (
    <Section header={t('customerApp.rate.section')}>
      {orders.map((o) => (
        <Cell
          key={o.orderNumber}
          onClick={() => go(`o/${o.orderNumber}`)}
          before={<IconTile icon={Star} color={TILE.yellow} />}
          title={t('customerApp.order.title', { number: o.orderNumber })}
          subtitle={t('customerApp.rate.ask')}
          chevron
        />
      ))}
    </Section>
  );
}
