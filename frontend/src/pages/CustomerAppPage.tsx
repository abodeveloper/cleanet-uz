import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  ChevronRight,
  CircleAlert,
  Phone,
  RefreshCw,
  Send,
} from 'lucide-react';
import { CompanyLogo, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { resources } from '@/i18n/resources';
import type { Locale, TranslationParams } from '@/i18n';
import { getNestedValue, interpolate } from '@/i18n/utils';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  customerAppApi,
  loadTelegramWebApp,
  type CustomerAppLocale,
  type CustomerAppOrderDetail,
  type CustomerAppOrderSummary,
  type CustomerAppOverview,
  type CustomerAppSession,
  type TelegramWebApp,
} from '@/modules/customer-app';

/**
 * Mijozning Telegram Mini App'i — «Kabinet»: hisob va buyurtmalar.
 *
 * FAQAT O'QISH. Bildirishnomalar va bir bosishli amallar (to'lash, baho)
 * botda qoladi — chatda kelgan xabar ko'rinadi, ilova ichidagisi emas.
 * Holat nomlari, o'lcham va sanalar serverdan bot bilan BITTA manbadan
 * keladi; bu yerda faqat yorliqlar.
 *
 * Til — mijozning bot tili (uz/ru), xodimning tanlovi emas: shuning uchun
 * umumiy til do'koni ishlatilmaydi (u xodim brauzerida ham saqlanadi).
 */
type T = (key: string, params?: TranslationParams) => string;

function useAppT(locale: CustomerAppLocale): T {
  const lang: Locale = locale === 'ru' ? 'ru' : 'uz-Latn';
  return useCallback(
    (key, params) =>
      interpolate(
        getNestedValue(resources[lang] as Record<string, unknown>, key) ??
          getNestedValue(resources['uz-Latn'] as Record<string, unknown>, key) ??
          key,
        params,
      ),
    [lang],
  );
}

type Boot =
  | { kind: 'loading' }
  | { kind: 'outside' }
  | { kind: 'error' }
  | { kind: 'ready'; session: CustomerAppSession; webApp: TelegramWebApp };

export function CustomerAppPage() {
  const { companyId = '', orderNumber } = useParams();
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const webApp = await loadTelegramWebApp();
      if (!alive) return;
      if (!webApp?.initData) {
        setBoot({ kind: 'outside' });
        return;
      }
      webApp.ready();
      webApp.expand();
      document.documentElement.classList.toggle('dark', webApp.colorScheme === 'dark');
      try {
        const session = await customerAppApi.session(companyId, webApp.initData);
        if (alive) setBoot({ kind: 'ready', session, webApp });
      } catch {
        if (alive) setBoot({ kind: 'error' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [companyId, attempt]);

  const locale: CustomerAppLocale = boot.kind === 'ready' ? boot.session.locale : 'uz';
  const t = useAppT(locale);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto max-w-lg px-4 pb-10 pt-4">
        {boot.kind === 'loading' ? <LoadingState /> : null}
        {boot.kind === 'outside' ? <CenterNote>{t('customerApp.openInTelegram')}</CenterNote> : null}
        {boot.kind === 'error' ? (
          <Retry t={t} onRetry={() => setAttempt((n) => n + 1)} />
        ) : null}
        {boot.kind === 'ready' && !boot.session.linked ? (
          <NotLinked t={t} webApp={boot.webApp} companyName={boot.session.companyName} />
        ) : null}
        {boot.kind === 'ready' && boot.session.linked ? (
          orderNumber ? (
            <OrderScreen
              t={t}
              locale={locale}
              webApp={boot.webApp}
              orderNumber={Number(orderNumber)}
            />
          ) : (
            <HomeScreen t={t} locale={locale} companyId={companyId} />
          )
        ) : null}
      </div>
    </div>
  );
}

function money(t: T, amount: number) {
  return t('customerApp.som', { amount: formatNumber(Math.round(amount)) });
}

function CenterNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mx-auto mt-24 max-w-xs text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function Retry({ t, onRetry }: { t: T; onRetry: () => void }) {
  return (
    <div className="mt-24 flex flex-col items-center gap-3 text-center">
      <CircleAlert className="size-8 text-muted-foreground" />
      <p className="text-sm">{t('customerApp.error')}</p>
      <Button variant="outline" onClick={onRetry}>
        <RefreshCw className="size-4" />
        {t('customerApp.retry')}
      </Button>
    </div>
  );
}

function NotLinked({
  t,
  webApp,
  companyName,
}: {
  t: T;
  webApp: TelegramWebApp;
  companyName: string;
}) {
  return (
    <div className="mt-20 flex flex-col items-center gap-3 text-center">
      <p className="text-sm text-muted-foreground">{companyName}</p>
      <h1 className="text-lg font-semibold">{t('customerApp.notLinked.title')}</h1>
      <p className="max-w-xs text-sm text-muted-foreground">{t('customerApp.notLinked.text')}</p>
      <Button className="mt-2" onClick={() => webApp.close()}>
        <Send className="size-4" />
        {t('customerApp.notLinked.back')}
      </Button>
    </div>
  );
}

// ─── Bosh ekran ────────────────────────────────────────────────────────

function HomeScreen({
  t,
  locale,
  companyId,
}: {
  t: T;
  locale: CustomerAppLocale;
  companyId: string;
}) {
  const navigate = useNavigate();
  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'overview', locale],
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  const open = data.orders.filter((o) => !o.closed);
  const closed = data.orders.filter((o) => o.closed);
  const openOrder = (n: number) => navigate(`/tg/${companyId}/${n}`);

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <CompanyLogo
          logoUrl={data.company.logoUrl}
          alt={data.company.name}
          name={data.company.name}
          className="size-10 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{data.company.name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {data.customer.fullName}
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

      <AccountCard t={t} data={data} />

      {data.orders.length === 0 ? (
        <CenterNote>{t('customerApp.empty')}</CenterNote>
      ) : null}
      {open.length ? (
        <OrderSection t={t} title={t('customerApp.sections.open')} orders={open} onOpen={openOrder} />
      ) : null}
      {closed.length ? (
        <OrderSection t={t} title={t('customerApp.sections.closed')} orders={closed} onOpen={openOrder} />
      ) : null}
    </div>
  );
}

/** Avval XULOSA — qarz bormi; raqamlar uning isboti. */
function AccountCard({ t, data }: { t: T; data: CustomerAppOverview }) {
  const { debt, debtDue, openDue, canPayOnline } = data.account;
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
      {debt > 0 ? (
        <div>
          <p className="text-sm text-muted-foreground">{t('customerApp.account.debt')}</p>
          <p className="text-2xl font-bold text-destructive tabular-nums">
            {money(t, debt)}
          </p>
          {debtDue ? (
            <p className="text-sm">
              {t('customerApp.account.debtDue')}: <b>{debtDue}</b>
            </p>
          ) : null}
          <p className="mt-1 text-xs text-muted-foreground">{t('customerApp.account.debtHint')}</p>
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
      {canPayOnline && (debt > 0 || openDue > 0) ? (
        <InfoCallout tone="primary" size="sm">
          {t('customerApp.account.payHint')}
        </InfoCallout>
      ) : null}
    </section>
  );
}

function OrderSection({
  t,
  title,
  orders,
  onOpen,
}: {
  t: T;
  title: string;
  orders: CustomerAppOrderSummary[];
  onOpen: (n: number) => void;
}) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-sm font-semibold text-muted-foreground">
        {title} · {orders.length}
      </h2>
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {orders.map((o) => (
          <button
            key={o.orderNumber}
            type="button"
            onClick={() => onOpen(o.orderNumber)}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-muted/60"
          >
            <span className="text-xl" aria-hidden>
              {o.emoji}
            </span>
            <span className="min-w-0 flex-1">
              {/* Holat nomi kesilmaydi — u qatorning asosiy javobi. */}
              <span className="block font-medium leading-snug">
                #{o.orderNumber} · {o.statusTitle}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {o.itemCount > 0 ? t('customerApp.order.items', { count: o.itemCount }) : o.statusHint}
              </span>
            </span>
            <OrderMoney t={t} order={o} />
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    </section>
  );
}

function OrderMoney({ t, order }: { t: T; order: CustomerAppOrderSummary }) {
  if (order.cancelled) {
    return <span className="text-xs text-muted-foreground">{t('customerApp.order.cancelled')}</span>;
  }
  if (order.total <= 0) {
    return <span className="text-xs text-muted-foreground">{t('customerApp.order.priceLater')}</span>;
  }
  return (
    <span className="text-right">
      <span className="block text-sm font-semibold tabular-nums">
        {money(t, order.remaining > 0 ? order.remaining : order.total)}
      </span>
      <span
        className={cn(
          'block text-xs',
          order.remaining > 0
            ? order.closed
              ? 'text-destructive'
              : 'text-muted-foreground'
            : 'text-emerald-700 dark:text-emerald-400',
        )}
      >
        {order.remaining > 0
          ? order.closed
            ? t('customerApp.detail.debt')
            : t('customerApp.order.toPay')
          : t('customerApp.order.paidUp')}
      </span>
    </span>
  );
}

// ─── Buyurtma tafsiloti ────────────────────────────────────────────────

function OrderScreen({
  t,
  locale,
  webApp,
  orderNumber,
}: {
  t: T;
  locale: CustomerAppLocale;
  webApp: TelegramWebApp;
  orderNumber: number;
}) {
  const navigate = useNavigate();
  const back = useMemo(() => () => navigate(-1), [navigate]);

  // Telegram'ning o'z «Orqaga» tugmasi — ilova ichida ikkinchi strelka yo'q.
  useEffect(() => {
    webApp.BackButton.onClick(back);
    webApp.BackButton.show();
    return () => {
      webApp.BackButton.offClick(back);
      webApp.BackButton.hide();
    };
  }, [webApp, back]);

  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'order', orderNumber, locale],
    queryFn: () => customerAppApi.order(orderNumber, locale),
    enabled: Number.isFinite(orderNumber),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-lg font-bold">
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

      {data.stages.length ? <Stages t={t} stages={data.stages} /> : null}
      <Items t={t} order={data} />
      <Billing t={t} order={data} />
    </div>
  );
}

function Stages({ t, stages }: { t: T; stages: CustomerAppOrderDetail['stages'] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
        {t('customerApp.detail.stages')}
      </h2>
      <ol className="space-y-0">
        {stages.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex flex-col items-center">
              <span
                className={cn(
                  'flex size-5 items-center justify-center rounded-full border-2',
                  s.state === 'done' && 'border-primary bg-primary text-primary-foreground',
                  s.state === 'current' && 'border-primary bg-background',
                  s.state === 'todo' && 'border-border bg-background',
                )}
              >
                {s.state === 'done' ? <Check className="size-3" /> : null}
                {s.state === 'current' ? (
                  <span className="size-2 rounded-full bg-primary" />
                ) : null}
              </span>
              {i < stages.length - 1 ? (
                <span
                  className={cn(
                    'my-0.5 w-0.5 flex-1 min-h-4',
                    s.state === 'done' ? 'bg-primary' : 'bg-border',
                  )}
                />
              ) : null}
            </span>
            <span
              className={cn(
                'pb-3 text-sm leading-5',
                s.state === 'current' && 'font-semibold',
                s.state === 'todo' && 'text-muted-foreground',
              )}
            >
              {s.title}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Items({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-2 text-sm font-semibold text-muted-foreground">
        {t('customerApp.detail.items')}
      </h2>
      {order.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('customerApp.detail.itemsEmpty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {order.items.map((item, i) => (
            <li key={i} className="py-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className={cn('font-medium', item.terminal && 'line-through text-muted-foreground')}>
                  {item.name}
                </span>
                {item.sum > 0 ? (
                  <span
                    className={cn(
                      'shrink-0 font-semibold tabular-nums',
                      item.terminal && 'line-through text-muted-foreground',
                    )}
                  >
                    {money(t, item.sum)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {item.terminal
                  ? t(item.terminal === 'cancelled' ? 'customerApp.detail.itemCancelled' : 'customerApp.detail.itemLost')
                  : [item.measure, item.rate].filter(Boolean).join(/\d/.test(item.measure) ? ' × ' : ' · ')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Billing({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  if (order.cancelled) return null;
  const { subtotal, discount, waived, debtDue } = order.billing;
  if (order.total <= 0) {
    return (
      <section className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
        {t('customerApp.detail.priceLater')}
      </section>
    );
  }
  const rows: [string, string, string?][] = [];
  if (subtotal > 0 && (discount > 0 || waived > 0)) {
    rows.push([t('customerApp.detail.subtotal'), money(t, subtotal)]);
  }
  if (discount > 0) rows.push([t('customerApp.detail.discount'), `−${money(t, discount)}`]);
  if (waived > 0) rows.push([t('customerApp.detail.waived'), `−${money(t, waived)}`]);

  return (
    <section className="space-y-2 rounded-2xl border border-border bg-card p-4 text-sm">
      <h2 className="font-semibold text-muted-foreground">{t('customerApp.detail.billing')}</h2>
      {rows.map(([label, value]) => (
        <Row key={label} label={label} value={value} />
      ))}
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
            <p className="text-xs text-muted-foreground">{t('customerApp.detail.payOnDelivery')}</p>
          ) : null}
        </>
      ) : (
        <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
          <Check className="size-4" />
          {t('customerApp.detail.fullyPaid')}
        </p>
      )}
    </section>
  );
}

function Row({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: 'danger';
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          'tabular-nums',
          strong && 'font-semibold',
          tone === 'danger' && 'text-destructive',
        )}
      >
        {value}
      </span>
    </div>
  );
}
