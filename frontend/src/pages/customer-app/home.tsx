import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Loader2, Phone, Plus, Star } from 'lucide-react';
import { CompanyLogo, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  customerAppApi,
  type CustomerAppActiveOrder,
  type CustomerAppOverview,
} from '@/modules/customer-app';
import { OrderList, OrderMoney, overviewKey } from './orders';
import {
  Card,
  Retry,
  StageBar,
  confirmAsk,
  haptic,
  money,
  useApp,
  type T,
} from './shared';

export function HomeTab() {
  const { t, locale, go } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  const toRate = data.orders.filter((o) => o.canRate);

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <CompanyLogo
          logoUrl={data.company.logoUrl}
          alt={data.company.name}
          name={data.company.name}
          className="size-11 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground">{data.company.name}</p>
          <p className="truncate text-lg font-bold">
            {t('customerApp.hello', { name: data.customer.fullName.split(' ')[0] })}
          </p>
        </div>
        {data.company.phone ? (
          <Button asChild size="icon" variant="outline" aria-label={t('customerApp.call')}>
            <a href={`tel:${data.company.phone}`}>
              <Phone className="size-4" />
            </a>
          </Button>
        ) : null}
      </header>

      {data.active.length ? <ActiveOrders orders={data.active} /> : null}

      {data.request ? <RequestCard request={data.request} /> : null}

      {data.ordering && !data.request ? (
        <button
          type="button"
          onClick={() => go('new')}
          className="flex w-full items-center gap-3 rounded-2xl bg-primary p-4 text-left text-primary-foreground shadow-[var(--shadow-card)] active:opacity-90"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/20">
            <Plus className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('customerApp.newOrder.cta')}</span>
            <span className="block text-sm opacity-90">
              {t('customerApp.newOrder.ctaHint')}
            </span>
          </span>
        </button>
      ) : null}

      <AccountCard t={t} data={data} />

      {toRate.length ? (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 px-1 text-sm font-semibold text-muted-foreground">
            <Star className="size-4 fill-amber-400 text-amber-400" />
            {t('customerApp.rate.section')}
          </h2>
          <OrderList orders={toRate} />
        </section>
      ) : null}

      {data.orders.length === 0 && !data.request ? (
        <p className="px-1 text-center text-sm text-muted-foreground">
          {t('customerApp.empty')}
        </p>
      ) : null}
    </div>
  );
}

/**
 * «Gilamim qayerda?» — bosh ekranning asosiy javobi. Bir nechta faol
 * buyurtma bo'lsa kartalar yonma-yon suriladi (har biri to'liq kenglikda).
 */
function ActiveOrders({ orders }: { orders: CustomerAppActiveOrder[] }) {
  const { t, go } = useApp();
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-sm font-semibold text-muted-foreground">
        {t('customerApp.activeTitle')} · {orders.length}
      </h2>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {orders.map((o) => (
          <button
            key={o.orderNumber}
            type="button"
            onClick={() => go(`o/${o.orderNumber}`)}
            className={cn(
              'shrink-0 snap-center space-y-3 rounded-2xl border border-border bg-card p-4 text-left shadow-[var(--shadow-card)] active:bg-muted/40',
              // Bir nechta bo'lsa keyingisi chetdan ko'rinib tursin — surish mumkinligi bilinsin.
              orders.length > 1 ? 'w-[85%]' : 'w-full',
            )}
          >
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-2xl">
                {o.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted-foreground">
                  {t('customerApp.order.title', { number: o.orderNumber })}
                </span>
                <span className="block font-semibold leading-snug">{o.statusTitle}</span>
              </span>
              <OrderMoney t={t} order={o} />
            </div>
            {o.stages.length ? <StageBar stages={o.stages} /> : null}
            {o.schedule ? (
              <p className="flex items-center gap-1.5 text-sm">
                <Clock className="size-4 text-muted-foreground" />
                {o.schedule.label}: <b>{o.schedule.value}</b>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{o.statusHint}</p>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

function RequestCard({
  request,
}: {
  request: NonNullable<CustomerAppOverview['request']>;
}) {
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
    <Card className="space-y-2 border-primary/30 bg-primary/5">
      <p className="flex items-center gap-2 font-semibold">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        {t('customerApp.request.title')}
      </p>
      <p className="text-sm text-muted-foreground">
        {t('customerApp.request.text')}
        {request.createdAt ? ` · ${request.createdAt}` : ''}
      </p>
      {request.services.length ? (
        <p className="text-sm">
          {t('customerApp.request.services')}: <b>{request.services.join(', ')}</b>
        </p>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 text-destructive"
        disabled={busy}
        onClick={() => void cancel()}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        {t('customerApp.request.cancel')}
      </Button>
    </Card>
  );
}

/** Avval XULOSA — qarz bormi; raqamlar uning isboti. */
function AccountCard({ t, data }: { t: T; data: CustomerAppOverview }) {
  const { debt, debtDue, openDue, canPayOnline } = data.account;
  return (
    <Card className="space-y-3">
      {debt > 0 ? (
        <div>
          <p className="text-sm text-muted-foreground">{t('customerApp.account.debt')}</p>
          <p className="text-2xl font-bold tabular-nums text-destructive">
            {money(t, debt)}
          </p>
          {debtDue ? (
            <p className="text-sm">
              {t('customerApp.account.debtDue')}: <b>{debtDue}</b>
            </p>
          ) : null}
          <p className="mt-1 text-xs text-muted-foreground">
            {t('customerApp.account.debtHint')}
          </p>
        </div>
      ) : (
        <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
          <Check className="size-5" />
          {t('customerApp.account.noDebt')}
        </p>
      )}
      {openDue > 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('customerApp.account.openDue', { amount: money(t, openDue) })}
        </p>
      ) : null}
      {canPayOnline && debt > 0 ? (
        <InfoCallout tone="primary" size="sm">
          {t('customerApp.account.payHint')}
        </InfoCallout>
      ) : null}
    </Card>
  );
}
