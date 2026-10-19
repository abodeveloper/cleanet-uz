import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, CreditCard, Loader2, Star } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  customerAppApi,
  type CustomerAppOrderDetail,
  type CustomerAppOrderSummary,
  type CustomerAppPayResult,
} from '@/modules/customer-app';
import {
  Card,
  CardTitle,
  CenterNote,
  Retry,
  Row,
  StageList,
  haptic,
  money,
  useApp,
  useBackButton,
  type T,
} from './shared';

export const overviewKey = (locale: string) => ['customer-app', 'overview', locale];
export const orderKey = (n: number, locale: string) => ['customer-app', 'order', n, locale];

// ─── Ro'yxat ───────────────────────────────────────────────────────────

export function OrderList({ orders }: { orders: CustomerAppOrderSummary[] }) {
  const { t, go } = useApp();
  return (
    <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {orders.map((o) => (
        <button
          key={o.orderNumber}
          type="button"
          onClick={() => go(`o/${o.orderNumber}`)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-muted/60"
        >
          <span className="text-xl" aria-hidden>
            {o.emoji}
          </span>
          {/* Holat nomi kesilmaydi — u qatorning asosiy javobi. */}
          <span className="min-w-0 flex-1">
            <span className="block font-medium leading-snug">
              #{o.orderNumber} · {o.statusTitle}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {o.canRate
                ? t('customerApp.rate.ask')
                : o.itemCount > 0
                  ? t('customerApp.order.items', { count: o.itemCount })
                  : o.statusHint}
            </span>
          </span>
          <OrderMoney t={t} order={o} />
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </button>
      ))}
    </div>
  );
}

export function OrderMoney({ t, order }: { t: T; order: CustomerAppOrderSummary }) {
  if (order.cancelled) {
    return (
      <span className="text-xs text-muted-foreground">{t('customerApp.order.cancelled')}</span>
    );
  }
  if (order.total <= 0) {
    return (
      <span className="max-w-24 text-right text-xs text-muted-foreground">
        {t('customerApp.order.priceLater')}
      </span>
    );
  }
  const due = order.remaining > 0;
  return (
    <span className="text-right">
      <span className="block text-sm font-semibold tabular-nums">
        {money(t, due ? order.remaining : order.total)}
      </span>
      <span
        className={cn(
          'block text-xs',
          due
            ? order.closed
              ? 'text-destructive'
              : 'text-muted-foreground'
            : 'text-emerald-700 dark:text-emerald-400',
        )}
      >
        {due
          ? order.closed
            ? t('customerApp.detail.debt')
            : t('customerApp.order.toPay')
          : t('customerApp.order.paidUp')}
      </span>
    </span>
  );
}

export function OrdersTab() {
  const { t, locale } = useApp();
  const [view, setView] = useState<'open' | 'closed'>('open');
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;
  const open = data.orders.filter((o) => !o.closed);
  const closed = data.orders.filter((o) => o.closed);
  const list = view === 'open' ? open : closed;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('customerApp.tabs.orders')}</h1>
      <div className="grid grid-cols-2 rounded-xl bg-muted p-1 text-sm">
        {(['open', 'closed'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={cn(
              'rounded-lg py-1.5 font-medium transition-colors',
              view === v ? 'bg-card shadow-sm' : 'text-muted-foreground',
            )}
          >
            {t(`customerApp.sections.${v}`)} · {(v === 'open' ? open : closed).length}
          </button>
        ))}
      </div>
      {list.length ? (
        <OrderList orders={list} />
      ) : (
        <CenterNote>
          {view === 'open' ? t('customerApp.ordersEmptyOpen') : t('customerApp.ordersEmptyClosed')}
        </CenterNote>
      )}
    </div>
  );
}

// ─── Tafsilot ──────────────────────────────────────────────────────────

export function OrderScreen() {
  const { t, locale, go } = useApp();
  const { orderNumber } = useParams();
  const n = Number(orderNumber);
  const back = useCallback(() => window.history.back(), []);
  useBackButton(back);

  const { data, isError, refetch } = useQuery({
    queryKey: orderKey(n, locale),
    queryFn: () => customerAppApi.order(n, locale),
    enabled: Number.isFinite(n),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <button
          type="button"
          onClick={() => go('orders')}
          className="text-xs font-medium text-muted-foreground"
        >
          {t('customerApp.tabs.orders')}
        </button>
        <h1 className="text-xl font-bold">
          {t('customerApp.order.title', { number: data.orderNumber })}
        </h1>
        <p className="font-medium">
          <span aria-hidden>{data.emoji}</span> {data.statusTitle}
        </p>
        <p className="text-sm text-muted-foreground">{data.statusHint}</p>
        {data.schedule ? (
          <p className="text-sm">
            {data.schedule.label}: <b>{data.schedule.value}</b>
          </p>
        ) : null}
      </header>

      {data.canRate ? <RateCard order={data} /> : null}
      {data.rating ? <RatedCard order={data} /> : null}
      {data.canPay ? <PayCard order={data} /> : null}

      {data.stages.length ? (
        <Card>
          <CardTitle>{t('customerApp.detail.stages')}</CardTitle>
          <StageList stages={data.stages} />
        </Card>
      ) : null}
      <Items t={t} order={data} />
      <Billing t={t} order={data} />
    </div>
  );
}

function Items({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  return (
    <Card>
      <CardTitle>{t('customerApp.detail.items')}</CardTitle>
      {order.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('customerApp.detail.itemsEmpty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {order.items.map((item, i) => (
            <li key={i} className="py-2 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <span
                  className={cn(
                    'font-medium',
                    item.terminal && 'text-muted-foreground line-through',
                  )}
                >
                  {item.name}
                </span>
                {item.sum > 0 ? (
                  <span
                    className={cn(
                      'shrink-0 font-semibold tabular-nums',
                      item.terminal && 'text-muted-foreground line-through',
                    )}
                  >
                    {money(t, item.sum)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {item.terminal
                  ? t(
                      item.terminal === 'cancelled'
                        ? 'customerApp.detail.itemCancelled'
                        : 'customerApp.detail.itemLost',
                    )
                  : [item.measure, item.rate]
                      .filter(Boolean)
                      .join(/\d/.test(item.measure) ? ' × ' : ' · ')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Billing({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  if (order.cancelled) return null;
  const { subtotal, discount, waived, debtDue } = order.billing;
  if (order.total <= 0) {
    return (
      <Card className="text-sm text-muted-foreground">
        {t('customerApp.detail.priceLater')}
      </Card>
    );
  }
  return (
    <Card className="space-y-2 text-sm">
      <CardTitle>{t('customerApp.detail.billing')}</CardTitle>
      {subtotal > 0 && (discount > 0 || waived > 0) ? (
        <Row label={t('customerApp.detail.subtotal')} value={money(t, subtotal)} />
      ) : null}
      {discount > 0 ? (
        <Row label={t('customerApp.detail.discount')} value={`−${money(t, discount)}`} />
      ) : null}
      {waived > 0 ? (
        <Row label={t('customerApp.detail.waived')} value={`−${money(t, waived)}`} />
      ) : null}
      <Row label={t('customerApp.detail.total')} value={money(t, order.total)} strong />
      <Row label={t('customerApp.detail.paid')} value={money(t, order.paid)} />
      {order.remaining > 0 ? (
        <>
          <Row
            label={order.closed ? t('customerApp.detail.debt') : t('customerApp.detail.toPay')}
            value={money(t, order.remaining)}
            strong
            tone={order.closed ? 'danger' : undefined}
          />
          {order.closed && debtDue ? (
            <Row label={t('customerApp.detail.debtDue')} value={debtDue} />
          ) : null}
          {!order.closed ? (
            <p className="text-xs text-muted-foreground">
              {t('customerApp.detail.payOnDelivery')}
            </p>
          ) : null}
        </>
      ) : (
        <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
          <Check className="size-4" />
          {t('customerApp.detail.fullyPaid')}
        </p>
      )}
    </Card>
  );
}

// ─── To'lash ───────────────────────────────────────────────────────────

/**
 * «To'lash» — qaror SERVERDA, botdagi tugmalar bilan bitta
 * (`resolvePayLink`): xodim kelishgan qismli havola o'zgarmaydi,
 * «Hammasini to'lash» — mijozning ATAYLAB tanlovi.
 */
function PayCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t, webApp } = useApp();
  const [busy, setBusy] = useState<'part' | 'full' | null>(null);
  const [result, setResult] = useState<CustomerAppPayResult | null>(null);

  const open = (url: string) => {
    haptic(webApp, 'tap');
    if (webApp.openLink) webApp.openLink(url);
    else window.open(url, '_blank');
  };

  const request = async (full: boolean) => {
    setBusy(full ? 'full' : 'part');
    try {
      const r = await customerAppApi.pay(order.orderNumber, full);
      setResult(r);
      // Butun qoldiqqa yoki xodim kelishmagan havola — darhol ochiladi.
      if (r.kind === 'link' && (full || r.amount + 0.5 >= r.remaining)) open(r.url);
    } catch {
      setResult({ kind: 'unavailable' });
    } finally {
      setBusy(null);
    }
  };

  const partial =
    result?.kind === 'link' && result.amount + 0.5 < result.remaining ? result : null;

  return (
    <Card className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {order.closed ? t('customerApp.detail.debt') : t('customerApp.detail.toPay')}
        </span>
        <span className="text-xl font-bold tabular-nums">{money(t, order.remaining)}</span>
      </div>
      {partial ? (
        <>
          <p className="text-sm">
            {t('customerApp.pay.partial', { amount: money(t, partial.amount) })}
          </p>
          <Button className="w-full" onClick={() => open(partial.url)}>
            <CreditCard className="size-4" />
            {t('customerApp.pay.part', { amount: money(t, partial.amount) })}
          </Button>
          <Button
            className="w-full"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void request(true)}
          >
            {busy === 'full' ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('customerApp.pay.all', { amount: money(t, partial.remaining) })}
          </Button>
        </>
      ) : (
        <Button className="w-full" disabled={busy !== null} onClick={() => void request(false)}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
          {t('customerApp.pay.button')}
        </Button>
      )}
      {result && result.kind !== 'link' ? (
        <p className="text-sm text-muted-foreground">
          {result.kind === 'in_progress'
            ? t('customerApp.pay.inProgress', { amount: money(t, result.amount) })
            : result.kind === 'gone'
              ? t(result.paid ? 'customerApp.pay.paid' : 'customerApp.pay.gone')
              : t('customerApp.pay.unavailable')}
        </p>
      ) : null}
    </Card>
  );
}

// ─── Baho ──────────────────────────────────────────────────────────────

/** Past bahoda (1–3) izoh so'raladi — rahbar sababsiz xabar olmasin. */
const LOW_RATING_MAX = 3;

function RateCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await customerAppApi.rate(order.orderNumber, stars, comment.trim() || null);
      haptic(webApp, 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: orderKey(order.orderNumber, locale) }),
        qc.invalidateQueries({ queryKey: overviewKey(locale) }),
      ]);
    } catch {
      haptic(webApp, 'error');
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <p className="font-semibold">{t('customerApp.rate.title')}</p>
      <div className="flex justify-center gap-2">
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            aria-label={String(s)}
            onClick={() => {
              setStars(s);
              haptic(webApp, 'select');
            }}
            className="p-1"
          >
            <Star
              className={cn(
                'size-9 transition-colors',
                s <= stars ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
              )}
            />
          </button>
        ))}
      </div>
      {stars > 0 ? (
        <>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 1000))}
            rows={3}
            placeholder={
              stars <= LOW_RATING_MAX
                ? t('customerApp.rate.lowPlaceholder')
                : t('customerApp.rate.highPlaceholder')
            }
          />
          <Button className="w-full" disabled={busy} onClick={() => void send()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('customerApp.rate.send')}
          </Button>
          {failed ? (
            <p className="text-sm text-destructive">{t('customerApp.error')}</p>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

function RatedCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t } = useApp();
  if (!order.rating) return null;
  return (
    <Card className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{t('customerApp.rate.yours')}</span>
        <span className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className={cn(
                'size-4',
                s <= order.rating!.stars
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-muted-foreground/40',
              )}
            />
          ))}
        </span>
      </div>
      {order.rating.comment ? (
        <p className="text-sm">«{order.rating.comment}»</p>
      ) : null}
    </Card>
  );
}
