import { Fragment, useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, CircleCheck, CreditCard, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  customerAppApi,
  type CustomerAppOrderDetail,
  type CustomerAppOrderSummary,
  type CustomerAppPayResult,
} from '@/modules/customer-app';
import { CenterNote, haptic, money, Retry, type T, useApp, useBackButton } from './shared';
import {
  Card,
  Chip,
  Divider,
  FloatingAction,
  Hero,
  IconBadge,
  PrimaryButton,
  ProgressRing,
  Reveal,
  Row,
  ScreenSkeleton,
  SectionTitle,
  Segmented,
  stageProgress,
} from './ui';

export const overviewKey = (locale: string) => ['customer-app', 'overview', locale];
export const orderKey = (n: number, locale: string) => ['customer-app', 'order', n, locale];

/** Pul holati — rangli chip bilan (to'lanadi / qarz / to'langan). */
export function MoneyStatus({ order }: { order: CustomerAppOrderSummary }) {
  const { t } = useApp();
  if (order.cancelled) return <Chip>{t('customerApp.order.cancelled')}</Chip>;
  if (order.total <= 0) return <Chip>{t('customerApp.order.priceLater')}</Chip>;
  const due = order.remaining > 0;
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="text-[15px] font-bold tabular-nums">
        {money(t, due ? order.remaining : order.total)}
      </span>
      <Chip tone={due ? (order.closed ? 'danger' : 'warning') : 'success'}>
        {due
          ? order.closed
            ? t('customerApp.detail.debt')
            : t('customerApp.order.toPay')
          : t('customerApp.order.paidUp')}
      </Chip>
    </span>
  );
}

export function OrderList({ orders }: { orders: CustomerAppOrderSummary[] }) {
  const { t, go } = useApp();
  return (
    <Card className="px-4 py-1.5">
      {orders.map((o, i) => (
        <div key={o.orderNumber}>
          {i > 0 ? <Divider /> : null}
          <Row
            onClick={() => go(`o/${o.orderNumber}`)}
            before={<IconBadge emoji={o.emoji} tone={o.cancelled ? 'slate' : o.closed ? 'green' : 'brand'} size={48} />}
            title={o.statusTitle}
            subtitle={
              o.canRate
                ? `№ ${o.orderNumber} · ${t('customerApp.rate.ask')}`
                : o.itemCount > 0
                  ? `№ ${o.orderNumber} · ${t('customerApp.order.items', { count: o.itemCount })}`
                  : `№ ${o.orderNumber}`
            }
            after={<MoneyStatus order={o} />}
          />
        </div>
      ))}
    </Card>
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
    <div className="pb-32">
      <Hero className="pb-16">
        <p className="text-[13px] font-medium text-white/75">{data.company.name}</p>
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.tabs.orders')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-5">
        <Reveal>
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
        </Reveal>
        <Reveal delay={80} key={view}>
          {list.length ? (
            <OrderList orders={list} />
          ) : (
            <Card>
              <CenterNote>
                {view === 'open'
                  ? t('customerApp.ordersEmptyOpen')
                  : t('customerApp.ordersEmptyClosed')}
              </CenterNote>
            </Card>
          )}
        </Reveal>
      </div>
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
  const p = data.closed && !data.cancelled ? 1 : stageProgress(data.stages);

  return (
    <div className={cn(data.canPay ? 'pb-36' : 'pb-12')}>
      <Hero className="pb-24 pt-8">
        <div className="flex flex-col items-center text-center">
          <ProgressRing value={p} size={124} stroke={9} light>
            <span className="ca-pop text-[48px]" aria-hidden>
              {data.emoji}
            </span>
          </ProgressRing>
          <p className="mt-4 text-[13px] font-semibold text-white/75">
            {t('customerApp.order.title', { number: data.orderNumber })}
            {data.stages.length ? ` · ${Math.round(p * 100)}%` : ''}
          </p>
          <h1 className="mt-0.5 text-[26px] font-extrabold leading-tight tracking-tight">
            {data.statusTitle}
          </h1>
          <p className="mt-1.5 max-w-xs text-[14px] text-white/80">{data.statusHint}</p>
          {data.schedule ? (
            <Chip tone="glass" className="mt-3 px-3 py-1.5 text-[13px]">
              <CalendarClock className="size-4" />
              {data.schedule.label}: {data.schedule.value}
            </Chip>
          ) : null}
        </div>
      </Hero>

      <div className="relative z-10 mx-auto -mt-14 max-w-lg space-y-6 px-5">
        {data.canRate ? (
          <Reveal>
            <RateCard order={data} />
          </Reveal>
        ) : null}
        {data.rating ? (
          <Reveal>
            <RatedCard order={data} />
          </Reveal>
        ) : null}
        {data.stages.length ? (
          <Reveal delay={60}>
            <Timeline stages={data.stages} />
          </Reveal>
        ) : null}
        <Reveal delay={120}>
          <ItemsCard t={t} order={data} />
        </Reveal>
        <Reveal delay={180}>
          <Receipt t={t} order={data} />
        </Reveal>
      </div>
      {data.canPay ? <PayAction order={data} /> : null}
    </div>
  );
}

/** Bosqichlar — rangli vaqt chizig'i, joriy qadam yonib turadi. */
function Timeline({ stages }: { stages: CustomerAppOrderDetail['stages'] }) {
  const { t } = useApp();
  return (
    <Card>
      <SectionTitle>{t('customerApp.detail.stages')}</SectionTitle>
      <ol>
        {stages.map((s, i) => {
          const last = i === stages.length - 1;
          return (
            <li key={i} className="flex gap-3.5">
              <span className="flex flex-col items-center">
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full',
                    s.state === 'current' && 'ca-pulse',
                  )}
                  style={
                    s.state === 'todo'
                      ? { background: 'var(--card-2)' }
                      : s.state === 'done'
                        ? { background: 'var(--accent)', color: '#fff' }
                        : { background: '#fff', border: '3px solid #3b82f6' }
                  }
                >
                  {s.state === 'done' ? <Check className="size-4" strokeWidth={3} /> : null}
                </span>
                {!last ? (
                  <span
                    className="my-1 min-h-5 w-0.75 flex-1 rounded-full"
                    style={{ background: s.state === 'done' ? 'var(--accent)' : 'var(--card-2)' }}
                  />
                ) : null}
              </span>
              <span
                className={cn(
                  'pb-5 pt-0.5 text-[15.5px] leading-6',
                  s.state === 'current' && 'font-bold',
                  s.state === 'done' && 'font-medium',
                  s.state === 'todo' && 'text-(--muted)',
                )}
              >
                {s.title}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function ItemsCard({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  return (
    <Card className="pb-3">
      <SectionTitle>{t('customerApp.detail.items')}</SectionTitle>
      {order.items.length === 0 ? (
        <p className="pb-2 text-[14px] text-(--muted)">{t('customerApp.detail.itemsEmpty')}</p>
      ) : (
        order.items.map((item, i) => (
          <div key={i}>
            {i > 0 ? <Divider /> : null}
            <Row
              title={
                <span className={cn(item.terminal && 'text-(--muted) line-through')}>{item.name}</span>
              }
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
                      'text-[15px] font-bold tabular-nums',
                      item.terminal && 'text-(--muted) line-through',
                    )}
                  >
                    {money(t, item.sum)}
                  </span>
                ) : null
              }
            />
          </div>
        ))
      )}
    </Card>
  );
}

/** Hisob — chek ko'rinishida: perforatsiyali qirra, pastda katta jami. */
function Receipt({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  if (order.cancelled) return null;
  // Chegirma va kechish mijozga BITTA qator — server `customerTotals` dan beradi.
  const { subtotal, discount, debtDue } = order.billing;
  const line = (label: string, value: string, cls?: string) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-[14.5px]">
      <span className="text-(--muted)">{label}</span>
      <span className={cn('font-semibold tabular-nums', cls)}>{value}</span>
    </div>
  );
  const due = order.remaining > 0;

  return (
    <div className="relative">
      <Card className="pb-6">
        <SectionTitle>{t('customerApp.detail.billing')}</SectionTitle>
        {order.total <= 0 ? (
          <p className="text-[14px] text-(--muted)">{t('customerApp.detail.priceLater')}</p>
        ) : (
          <>
            {subtotal > 0 && discount > 0
              ? line(t('customerApp.detail.subtotal'), money(t, subtotal))
              : null}
            {(order.billing.discounts?.length
              ? order.billing.discounts
              : discount > 0
                ? [{ kind: 'amount' as const, amount: discount }]
                : []
            ).map((d) => (
              <Fragment key={d.kind}>
                {line(
                  d.kind === 'percent'
                    ? `${t('customerApp.detail.discount')} (${d.percent}%)`
                    : d.kind === 'extra'
                      ? t('customerApp.detail.discountExtra')
                      : t('customerApp.detail.discount'),
                  `−${money(t, d.amount)}`,
                  'text-[#10b981]',
                )}
              </Fragment>
            ))}
            {line(t('customerApp.detail.total'), money(t, order.total))}
            {line(t('customerApp.detail.paid'), money(t, order.paid))}
            {order.closed && due && debtDue ? line(t('customerApp.detail.debtDue'), debtDue) : null}

            {/* Perforatsiya — chekning yirtiladigan chizig'i. */}
            <div className="relative -mx-5 my-4">
              <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-(--bg)" />
              <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-(--bg)" />
              <div className="mx-5 border-t-2 border-dashed border-(--line)" />
            </div>

            {due ? (
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold uppercase tracking-wider text-(--muted)">
                    {order.closed ? t('customerApp.detail.debt') : t('customerApp.detail.toPay')}
                  </p>
                  {!order.closed ? (
                    <p className="text-[12.5px] text-(--muted)">{t('customerApp.detail.payOnDelivery')}</p>
                  ) : null}
                </div>
                <p
                  className="shrink-0 whitespace-nowrap text-[26px] font-extrabold leading-none tracking-tight tabular-nums"
                  style={{ color: order.closed ? '#f43f5e' : 'var(--text)' }}
                >
                  {money(t, order.remaining)}
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <IconBadge icon={CircleCheck} tone="green" size={40} />
                <p className="text-[16px] font-bold">{t('customerApp.detail.fullyPaid')}</p>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

// ─── To'lash ───────────────────────────────────────────────────────────

/**
 * «To'lash» — pastda suzuvchi tugma. Qaror SERVERDA, botdagi tugmalar bilan
 * bitta (`resolvePayLink`): xodim kelishgan qismli havola o'zgarmaydi,
 * «Hammasini to'lash» — mijozning ATAYLAB tanlovi.
 */
function PayAction({ order }: { order: CustomerAppOrderDetail }) {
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
      if (r.kind === 'link' && (full || r.amount + 0.5 >= r.remaining)) open(r.url);
      else if (r.kind !== 'link') haptic(webApp, 'error');
    } catch {
      setResult({ kind: 'unavailable' });
      haptic(webApp, 'error');
    } finally {
      setBusy(null);
    }
  };

  const partial =
    result?.kind === 'link' && result.amount + 0.5 < result.remaining ? result : null;

  return (
    <FloatingAction>
      {partial ? (
        <div className="ca-up space-y-2.5 rounded-3xl bg-(--card) p-4 shadow-(--shadow)">
          <p className="text-center text-[13.5px] text-(--muted)">
            {t('customerApp.pay.partial', { amount: money(t, partial.amount) })}
          </p>
          <PrimaryButton onClick={() => open(partial.url)}>
            <CreditCard className="size-5" />
            {t('customerApp.pay.part', { amount: money(t, partial.amount) })}
          </PrimaryButton>
          <PrimaryButton variant="soft" busy={busy === 'full'} onClick={() => void request(true)}>
            {t('customerApp.pay.all', { amount: money(t, partial.remaining) })}
          </PrimaryButton>
        </div>
      ) : (
        <>
          {result && result.kind !== 'link' ? (
            <p className="mb-2 text-center text-[13.5px] text-(--muted)">
              {result.kind === 'in_progress'
                ? t('customerApp.pay.inProgress', { amount: money(t, result.amount) })
                : result.kind === 'gone'
                  ? t(result.paid ? 'customerApp.pay.paid' : 'customerApp.pay.gone')
                  : t('customerApp.pay.unavailable')}
            </p>
          ) : null}
          <PrimaryButton busy={busy !== null} onClick={() => void request(false)}>
            <CreditCard className="size-5" />
            {t('customerApp.pay.mainButton', { amount: money(t, order.remaining) })}
          </PrimaryButton>
        </>
      )}
    </FloatingAction>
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
    <Card className="text-center">
      <p className="text-[18px] font-extrabold">{t('customerApp.rate.title')}</p>
      <p className="mt-1 text-[13.5px] text-(--muted)">{t('customerApp.rate.subtitle')}</p>
      <div className="mt-4 flex justify-center gap-1.5">
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            aria-label={String(s)}
            onClick={() => {
              setStars(s);
              haptic(webApp, 'select');
            }}
            className="ca-press p-0.5"
          >
            <Star
              className="size-11 transition-all"
              style={
                s <= stars
                  ? { fill: '#fbbf24', color: '#f59e0b', filter: 'drop-shadow(0 4px 10px rgba(245,158,11,.45))' }
                  : { color: 'var(--card-2)', fill: 'var(--card-2)' }
              }
            />
          </button>
        ))}
      </div>
      {stars > 0 ? (
        <div className="ca-up mt-4 space-y-3 text-left">
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 1000))}
            rows={3}
            placeholder={
              stars <= LOW_RATING_MAX
                ? t('customerApp.rate.lowPlaceholder')
                : t('customerApp.rate.highPlaceholder')
            }
            className="w-full resize-none rounded-[16px] bg-(--card-2) px-4 py-3 text-[15px] outline-none placeholder:text-(--muted)"
          />
          <PrimaryButton busy={busy} onClick={() => void send()}>
            {t('customerApp.rate.send')}
          </PrimaryButton>
          {failed ? (
            <p className="text-center text-[13px] text-[#f43f5e]">{t('customerApp.error')}</p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function RatedCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t } = useApp();
  if (!order.rating) return null;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] font-bold">{t('customerApp.rate.yours')}</p>
        <span className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className="size-5"
              style={
                s <= order.rating!.stars
                  ? { fill: '#fbbf24', color: '#f59e0b' }
                  : { color: 'var(--card-2)', fill: 'var(--card-2)' }
              }
            />
          ))}
        </span>
      </div>
      {order.rating.comment ? (
        <p className="mt-2 text-[14px] text-(--muted)">«{order.rating.comment}»</p>
      ) : null}
    </Card>
  );
}

