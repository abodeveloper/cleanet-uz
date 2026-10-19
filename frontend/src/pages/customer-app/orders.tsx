import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleCheck, CreditCard, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  customerAppApi,
  type CustomerAppOrderDetail,
  type CustomerAppOrderSummary,
  type CustomerAppPayResult,
} from '@/modules/customer-app';
import {
  CenterNote,
  Retry,
  haptic,
  money,
  useApp,
  useBackButton,
  type T,
} from './shared';
import {
  Cell,
  IconTile,
  MainAction,
  ScreenSkeleton,
  Section,
  Segmented,
  TILE,
} from './ui';

export const overviewKey = (locale: string) => ['customer-app', 'overview', locale];
export const orderKey = (n: number, locale: string) => ['customer-app', 'order', n, locale];

/** Qator o'ng tomoni: summa va uning ma'nosi (to'lanadi / qarz / to'langan). */
export function OrderAfter({ order }: { order: CustomerAppOrderSummary }) {
  const { t } = useApp();
  if (order.cancelled) {
    return <span className="text-[14px]">{t('customerApp.order.cancelled')}</span>;
  }
  if (order.total <= 0) return null;
  const due = order.remaining > 0;
  return (
    <span className="block leading-tight">
      <span className="block text-[15px] font-semibold text-(--app-text) tabular-nums">
        {money(t, due ? order.remaining : order.total)}
      </span>
      <span
        className="block text-[12px]"
        style={{
          color: due
            ? order.closed
              ? 'var(--app-destructive)'
              : 'var(--app-hint)'
            : '#34c759',
        }}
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

export function OrderCells({ orders }: { orders: CustomerAppOrderSummary[] }) {
  const { t, go } = useApp();
  return (
    <>
      {orders.map((o) => (
        <Cell
          key={o.orderNumber}
          onClick={() => go(`o/${o.orderNumber}`)}
          before={<IconTile emoji={o.emoji} size={40} />}
          title={<span className="font-medium">{o.statusTitle}</span>}
          subtitle={
            o.canRate
              ? `#${o.orderNumber} · ${t('customerApp.rate.ask')}`
              : o.itemCount > 0
                ? `#${o.orderNumber} · ${t('customerApp.order.items', { count: o.itemCount })}`
                : `#${o.orderNumber}`
          }
          after={<OrderAfter order={o} />}
          chevron
        />
      ))}
    </>
  );
}

export function OrdersTab() {
  const { t, locale, webApp } = useApp();
  const [view, setView] = useState<'open' | 'closed'>('open');
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const open = data.orders.filter((o) => !o.closed);
  const closed = data.orders.filter((o) => o.closed);
  const list = view === 'open' ? open : closed;

  return (
    <div className="space-y-5">
      <h1 className="px-1 pt-2 text-[28px] font-bold leading-tight">
        {t('customerApp.tabs.orders')}
      </h1>
      <Segmented
        value={view}
        onChange={(v) => {
          haptic(webApp, 'select');
          setView(v);
        }}
        options={[
          { value: 'open', label: `${t('customerApp.sections.open')} · ${open.length}` },
          { value: 'closed', label: `${t('customerApp.sections.closed')} · ${closed.length}` },
        ]}
      />
      {list.length ? (
        <Section key={view}>
          <OrderCells orders={list} />
        </Section>
      ) : (
        <CenterNote>
          {view === 'open'
            ? t('customerApp.ordersEmptyOpen')
            : t('customerApp.ordersEmptyClosed')}
        </CenterNote>
      )}
    </div>
  );
}

// ─── Tafsilot ──────────────────────────────────────────────────────────

export function OrderScreen() {
  const { t, locale } = useApp();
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
  if (!data) return <ScreenSkeleton />;

  return (
    <div className={cn('space-y-6', data.canPay && 'pb-24')}>
      <header className="tg-in flex flex-col items-center pt-2 text-center">
        <span
          className="tg-pop flex size-20 items-center justify-center rounded-full text-[40px]"
          style={{ background: 'color-mix(in srgb, var(--app-button) 14%, var(--app-section))' }}
        >
          {data.emoji}
        </span>
        <p className="mt-3 text-[15px] text-(--app-hint)">
          {t('customerApp.order.title', { number: data.orderNumber })}
        </p>
        <h1 className="text-[22px] font-semibold leading-tight">{data.statusTitle}</h1>
        <p className="mt-1 max-w-xs text-[15px] text-(--app-hint)">{data.statusHint}</p>
      </header>

      {data.schedule ? (
        <Section>
          <Cell
            title={data.schedule.label}
            after={<span className="font-medium text-(--app-text)">{data.schedule.value}</span>}
          />
        </Section>
      ) : null}

      {data.canRate ? <RateSection order={data} /> : null}
      {data.rating ? <RatedSection order={data} /> : null}

      {data.stages.length ? (
        <Section header={t('customerApp.detail.stages')}>
          {data.stages.map((s, i) => (
            <Cell
              key={i}
              before={
                <span
                  className="flex size-7.5 items-center justify-center rounded-full"
                  style={{
                    background:
                      s.state === 'done'
                        ? 'var(--app-button)'
                        : s.state === 'current'
                          ? 'color-mix(in srgb, var(--app-button) 18%, transparent)'
                          : 'color-mix(in srgb, var(--app-hint) 15%, transparent)',
                    color: 'var(--app-button-text)',
                  }}
                >
                  {s.state === 'done' ? <Check className="size-4" strokeWidth={3} /> : null}
                  {s.state === 'current' ? (
                    <span className="size-2.5 animate-pulse rounded-full bg-(--app-button)" />
                  ) : null}
                </span>
              }
              title={
                <span
                  className={cn(
                    s.state === 'current' && 'font-semibold',
                    s.state === 'todo' && 'text-(--app-hint)',
                  )}
                >
                  {s.title}
                </span>
              }
            />
          ))}
        </Section>
      ) : null}

      <ItemsSection t={t} order={data} />
      <BillingSection t={t} order={data} />
      {data.canPay ? <PayAction order={data} /> : null}
    </div>
  );
}

function ItemsSection({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  return (
    <Section
      header={t('customerApp.detail.items')}
      footer={order.items.length === 0 ? t('customerApp.detail.itemsEmpty') : undefined}
    >
      {order.items.length === 0 ? (
        <Cell title={<span className="text-(--app-hint)">—</span>} />
      ) : (
        order.items.map((item, i) => (
          <Cell
            key={i}
            title={<span className={cn(item.terminal && 'text-(--app-hint) line-through')}>{item.name}</span>}
            subtitle={
              item.terminal
                ? t(
                    item.terminal === 'cancelled'
                      ? 'customerApp.detail.itemCancelled'
                      : 'customerApp.detail.itemLost',
                  )
                : [item.measure, item.rate]
                    .filter(Boolean)
                    .join(/\d/.test(item.measure) ? ' × ' : ' · ')
            }
            after={
              item.sum > 0 ? (
                <span
                  className={cn(
                    'font-medium tabular-nums text-(--app-text)',
                    item.terminal && 'text-(--app-hint) line-through',
                  )}
                >
                  {money(t, item.sum)}
                </span>
              ) : null
            }
          />
        ))
      )}
    </Section>
  );
}

function BillingSection({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  if (order.cancelled) return null;
  const { subtotal, discount, waived, debtDue } = order.billing;
  if (order.total <= 0) {
    return (
      <Section header={t('customerApp.detail.billing')} footer={t('customerApp.detail.priceLater')}>
        <Cell title={t('customerApp.detail.total')} after="—" />
      </Section>
    );
  }
  const value = (v: string, cls?: string) => (
    <span className={cn('tabular-nums text-(--app-text)', cls)}>{v}</span>
  );
  const due = order.remaining > 0;
  return (
    <Section
      header={t('customerApp.detail.billing')}
      footer={due && !order.closed ? t('customerApp.detail.payOnDelivery') : undefined}
    >
      {subtotal > 0 && (discount > 0 || waived > 0) ? (
        <Cell title={t('customerApp.detail.subtotal')} after={value(money(t, subtotal))} />
      ) : null}
      {discount > 0 ? (
        <Cell title={t('customerApp.detail.discount')} after={value(`−${money(t, discount)}`)} />
      ) : null}
      {waived > 0 ? (
        <Cell title={t('customerApp.detail.waived')} after={value(`−${money(t, waived)}`)} />
      ) : null}
      <Cell
        title={<span className="font-semibold">{t('customerApp.detail.total')}</span>}
        after={value(money(t, order.total), 'font-semibold')}
      />
      <Cell title={t('customerApp.detail.paid')} after={value(money(t, order.paid))} />
      {due ? (
        <>
          <Cell
            title={
              <span className="font-semibold">
                {order.closed ? t('customerApp.detail.debt') : t('customerApp.detail.toPay')}
              </span>
            }
            after={
              <span
                className="font-semibold tabular-nums"
                style={{ color: order.closed ? 'var(--app-destructive)' : 'var(--app-text)' }}
              >
                {money(t, order.remaining)}
              </span>
            }
          />
          {order.closed && debtDue ? (
            <Cell title={t('customerApp.detail.debtDue')} after={value(debtDue)} />
          ) : null}
        </>
      ) : (
        <Cell
          before={<IconTile icon={CircleCheck} color={TILE.green} />}
          title={t('customerApp.detail.fullyPaid')}
        />
      )}
    </Section>
  );
}

// ─── To'lash ───────────────────────────────────────────────────────────

/**
 * «To'lash» — pastdagi asosiy tugma. Qaror SERVERDA, botdagi tugmalar bilan
 * bitta (`resolvePayLink`): xodim kelishgan qismli havola o'zgarmaydi,
 * «Hammasini to'lash» — mijozning ATAYLAB tanlovi (alohida qator).
 */
function PayAction({ order }: { order: CustomerAppOrderDetail }) {
  const { t, webApp } = useApp();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CustomerAppPayResult | null>(null);

  const open = (url: string) => {
    haptic(webApp, 'tap');
    if (webApp.openLink) webApp.openLink(url);
    else window.open(url, '_blank');
  };

  const request = async (full: boolean) => {
    setBusy(true);
    try {
      const r = await customerAppApi.pay(order.orderNumber, full);
      setResult(r);
      if (r.kind === 'link' && (full || r.amount + 0.5 >= r.remaining)) open(r.url);
      else if (r.kind !== 'link') haptic(webApp, 'error');
    } catch {
      setResult({ kind: 'unavailable' });
      haptic(webApp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const partial =
    result?.kind === 'link' && result.amount + 0.5 < result.remaining ? result : null;

  return (
    <>
      {partial ? (
        <Section header={t('customerApp.pay.header')} footer={t('customerApp.pay.partialHint')}>
          <Cell
            before={<IconTile icon={CreditCard} color={TILE.blue} />}
            title={t('customerApp.pay.part', { amount: money(t, partial.amount) })}
            subtitle={t('customerApp.pay.partial', { amount: money(t, partial.amount) })}
            onClick={() => open(partial.url)}
            tone="accent"
            chevron
          />
          <Cell
            before={<IconTile icon={CreditCard} color={TILE.green} />}
            title={t('customerApp.pay.all', { amount: money(t, partial.remaining) })}
            onClick={busy ? undefined : () => void request(true)}
            tone="accent"
            chevron
          />
        </Section>
      ) : null}
      {result && result.kind !== 'link' ? (
        <p className="px-4 text-center text-[14px] text-(--app-hint)">
          {result.kind === 'in_progress'
            ? t('customerApp.pay.inProgress', { amount: money(t, result.amount) })
            : result.kind === 'gone'
              ? t(result.paid ? 'customerApp.pay.paid' : 'customerApp.pay.gone')
              : t('customerApp.pay.unavailable')}
        </p>
      ) : null}
      <MainAction
        webApp={webApp}
        visible={!partial}
        text={t('customerApp.pay.mainButton', { amount: money(t, order.remaining) })}
        progress={busy}
        onClick={() => void request(false)}
      />
    </>
  );
}

// ─── Baho ──────────────────────────────────────────────────────────────

/** Past bahoda (1–3) izoh so'raladi — rahbar sababsiz xabar olmasin. */
const LOW_RATING_MAX = 3;

function RateSection({ order }: { order: CustomerAppOrderDetail }) {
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
    <Section
      header={t('customerApp.rate.title')}
      footer={failed ? <span className="text-(--app-destructive)">{t('customerApp.error')}</span> : undefined}
    >
      <div className="flex justify-center gap-1 px-4 py-4">
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            aria-label={String(s)}
            onClick={() => {
              setStars(s);
              haptic(webApp, 'select');
            }}
            className="p-1 transition-transform active:scale-90"
          >
            <Star
              className="size-10 transition-colors"
              style={
                s <= stars
                  ? { fill: '#ffcc00', color: '#ffcc00' }
                  : { color: 'color-mix(in srgb, var(--app-hint) 45%, transparent)' }
              }
            />
          </button>
        ))}
      </div>
      {stars > 0 ? (
        <>
          <div className="tg-cell px-4 py-2" style={{ ['--tg-inset' as string]: '16px' }}>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 1000))}
              rows={3}
              placeholder={
                stars <= LOW_RATING_MAX
                  ? t('customerApp.rate.lowPlaceholder')
                  : t('customerApp.rate.highPlaceholder')
              }
              className="w-full resize-none bg-transparent text-[17px] outline-none placeholder:text-(--app-hint)"
            />
          </div>
          <Cell
            title={<span className="block text-center font-semibold">{t('customerApp.rate.send')}</span>}
            tone="accent"
            onClick={busy ? undefined : () => void send()}
          />
        </>
      ) : null}
    </Section>
  );
}

function RatedSection({ order }: { order: CustomerAppOrderDetail }) {
  const { t } = useApp();
  if (!order.rating) return null;
  return (
    <Section header={t('customerApp.rate.yours')}>
      <Cell
        title={
          <span className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className="size-5"
                style={
                  s <= order.rating!.stars
                    ? { fill: '#ffcc00', color: '#ffcc00' }
                    : { color: 'color-mix(in srgb, var(--app-hint) 45%, transparent)' }
                }
              />
            ))}
          </span>
        }
        subtitle={order.rating.comment ? `«${order.rating.comment}»` : undefined}
      />
    </Section>
  );
}
