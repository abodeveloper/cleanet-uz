import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  CircleCheck,
  Package,
  Phone,
  Plus,
  Star,
  Tag,
  Wallet,
} from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { SceneIllustration, customerScene } from '@/components/illustrations';
import {
  customerAppApi,
  type CustomerAppActiveOrder,
  type CustomerAppOverview,
} from '@/modules/customer-app';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { Retry, confirmAsk, haptic, money, useApp } from './shared';
import {
  Avatar,
  Card,
  Chip,
  Divider,
  Hero,
  IconBadge,
  PrimaryButton,
  ProgressRing,
  Reveal,
  Row,
  ScreenSkeleton,
  SectionTitle,
  stageProgress,
} from './ui';
import { WorksStrip } from './works';

export function HomeTab() {
  const { t, locale } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  // Ishlar katalog bilan keladi (Narxlar bilan bir so'rov, kesh umumiy).
  const { data: catalog } = useCatalog();
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toRate = data.orders.filter((o) => o.canRate);
  const works = catalog?.portfolio ?? [];

  return (
    <div className="pb-32">
      <Hero image={works[0]?.after ? mediaUrl(works[0].after) : null}>
        <HeroHeader data={data} />
      </Hero>
      <div className="relative z-10 mx-auto -mt-14 max-w-lg space-y-7 px-5">
        <Reveal>
          <AccountCard data={data} />
        </Reveal>
        <Reveal delay={60}>
          <QuickActions data={data} />
        </Reveal>
        {data.request ? (
          <Reveal delay={120}>
            <RequestCard request={data.request} />
          </Reveal>
        ) : null}
        {data.active.length ? (
          <Reveal delay={160}>
            <ActiveOrders orders={data.active} />
          </Reveal>
        ) : null}
        {data.ordering && !data.request ? (
          <Reveal delay={200}>
            <PromoCard />
          </Reveal>
        ) : null}
        {works.length ? (
          <Reveal delay={220}>
            <WorksStrip works={works.slice(0, 8)} />
          </Reveal>
        ) : null}
        {toRate.length ? (
          <Reveal delay={240}>
            <RateCard orders={toRate} />
          </Reveal>
        ) : null}
      </div>
    </div>
  );
}

function HeroHeader({ data }: { data: CustomerAppOverview }) {
  const { t, webApp } = useApp();
  return (
    <div className="flex items-center gap-3">
      <Avatar name={data.company.name} src={mediaUrl(data.company.logoUrl)} size={48} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-white/75">{data.company.name}</p>
        <p className="truncate text-[22px] font-extrabold leading-tight tracking-tight">
          {t('customerApp.hello', { name: data.customer.fullName.split(' ')[0] })}
        </p>
      </div>
      {data.company.phone ? (
        <a
          href={`tel:${data.company.phone}`}
          onClick={() => haptic(webApp, 'tap')}
          aria-label={t('customerApp.call')}
          className="ca-press flex size-11 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30 backdrop-blur"
        >
          <Phone className="size-5" />
        </a>
      ) : null}
    </div>
  );
}

/**
 * Hisob — bank ilovasidagi balans kartasi kabi. Avval XULOSA (qarz bormi),
 * keyin isboti; to'lov tugmasi qarzli buyurtmaga olib boradi.
 */
function AccountCard({ data }: { data: CustomerAppOverview }) {
  const { t, go } = useApp();
  const { debt, debtDue, openDue, canPayOnline } = data.account;
  const debtOrder = [...data.orders].reverse().find((o) => o.closed && o.remaining > 0);

  return (
    <Card className="overflow-hidden p-0">
      <div className="p-5">
        {debt > 0 ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold uppercase tracking-wider text-(--muted)">
                {t('customerApp.account.debt')}
              </p>
              {debtDue ? (
                <Chip tone="danger">
                  <CalendarClock className="size-3.5" />
                  {debtDue}
                </Chip>
              ) : null}
            </div>
            <p className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight tabular-nums">
              {money(t, debt)}
            </p>
            <p className="mt-2 text-[13px] text-(--muted)">{t('customerApp.account.debtHint')}</p>
            {canPayOnline && debtOrder ? (
              <PrimaryButton className="mt-4 h-12" onClick={() => go(`o/${debtOrder.orderNumber}`)}>
                <Wallet className="size-5" />
                {t('customerApp.quick.pay')}
              </PrimaryButton>
            ) : null}
          </>
        ) : (
          <div className="flex items-center gap-3.5">
            <IconBadge icon={CircleCheck} tone="green" size={48} />
            <div>
              <p className="text-[18px] font-bold">{t('customerApp.account.noDebt')}</p>
              <p className="text-[13px] text-(--muted)">{t('customerApp.account.noDebtHint')}</p>
            </div>
          </div>
        )}
      </div>
      {openDue > 0 ? (
        <div className="flex items-center justify-between gap-3 bg-(--card-2) px-5 py-3.5 text-[14px]">
          <span className="text-(--muted)">{t('customerApp.account.openDueTitle')}</span>
          <span className="font-bold tabular-nums">{money(t, openDue)}</span>
        </div>
      ) : null}
    </Card>
  );
}

function QuickActions({ data }: { data: CustomerAppOverview }) {
  const { t, go, webApp } = useApp();
  const canOrder = data.ordering && !data.request;
  const items = [
    ...(canOrder
      ? [{ key: 'new', icon: Plus, label: t('customerApp.quick.order'), run: () => go('new') }]
      : []),
    { key: 'orders', icon: Package, label: t('customerApp.quick.orders'), run: () => go('orders') },
    { key: 'prices', icon: Tag, label: t('customerApp.quick.prices'), run: () => go('prices') },
    { key: 'contact', icon: Phone, label: t('customerApp.tabs.contact'), run: () => go('contact') },
  ];

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={() => {
            haptic(webApp, 'tap');
            a.run();
          }}
          className="ca-press flex flex-col items-center gap-2"
        >
          <IconBadge icon={a.icon} size={56} />
          <span className="text-[12.5px] font-semibold leading-tight">{a.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Faol buyurtmalar — har biri progress halqali karta, yonma-yon suriladi. */
function ActiveOrders({ orders }: { orders: CustomerAppActiveOrder[] }) {
  const { t, go } = useApp();
  return (
    <section>
      <SectionTitle
        action={
          <button
            type="button"
            onClick={() => go('orders')}
            className="text-[14px] font-semibold text-[#3b82f6]"
          >
            {t('customerApp.seeAll')}
          </button>
        }
      >
        {t('customerApp.activeTitle')}
      </SectionTitle>
      <div className="ca-scroll -mx-5 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-5 pb-3">
        {orders.map((o) => {
          const p = stageProgress(o.stages);
          // Rasm faqat bosqichga HAQIQATAN mos bo'lsa: yuvilmoqda va yo'lda.
          const scene = customerScene(o);
          return (
            <Card
              key={o.orderNumber}
              onClick={() => go(`o/${o.orderNumber}`)}
              className={(orders.length > 1 ? 'w-[84%]' : 'w-full') + ' shrink-0 snap-center'}
            >
              {scene ? (
                <div className="-mt-1 mb-1 flex justify-center">
                  <SceneIllustration scene={scene} className="max-w-[230px]" />
                </div>
              ) : null}
              <div className="flex items-center gap-4 pb-4">
                <ProgressRing value={p} size={72} stroke={7}>
                  <span className="text-[28px]" aria-hidden>
                    {o.emoji}
                  </span>
                </ProgressRing>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-(--muted)">
                    {t('customerApp.order.title', { number: o.orderNumber })} · {Math.round(p * 100)}%
                  </p>
                  <p className="mt-0.5 text-[17px] font-bold leading-snug">{o.statusTitle}</p>
                </div>
              </div>
              <Divider />
              <div className="mt-3.5 flex items-center justify-between gap-2">
                {o.schedule ? (
                  <Chip tone="brand">
                    <CalendarClock className="size-3.5" />
                    {o.schedule.value}
                  </Chip>
                ) : (
                  <span className="truncate text-[13px] text-(--muted)">{o.statusHint}</span>
                )}
                {o.total > 0 && o.remaining > 0 ? (
                  <span className="whitespace-nowrap text-[15px] font-bold tabular-nums">
                    {money(t, o.remaining)}
                  </span>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

/**
 * «Buyurtma berish» — reklama banneri: brend rangi va savat illyustratsiyasi.
 * Bezak belgilari («✨ Tez va oson») ATAYLAB yo'q — banner o'zi yetarli.
 */
function PromoCard() {
  const { t, go, webApp } = useApp();
  return (
    <div
      className="relative overflow-hidden rounded-[26px] p-5 text-white shadow-(--shadow)"
      style={{ background: 'var(--brand)' }}
    >
      <span className="pointer-events-none absolute -right-8 -top-10 size-40 rounded-full bg-white/15 blur-xl" />
      <span
        className="pointer-events-none absolute -bottom-3 right-3 select-none text-[78px] leading-none"
        aria-hidden
      >
        🧺
      </span>
      <div className="relative max-w-[68%]">
        <p className="text-[20px] font-extrabold leading-tight">{t('customerApp.promo.title')}</p>
        <p className="mt-1 text-[13.5px] text-white/85">{t('customerApp.promo.text')}</p>
        <button
          type="button"
          onClick={() => {
            haptic(webApp, 'tap');
            go('new');
          }}
          className="ca-press mt-4 rounded-[14px] bg-white px-4 py-2.5 text-[14.5px] font-bold text-[#1d4ed8] shadow-lg"
        >
          {t('customerApp.newOrder.cta')}
        </button>
      </div>
    </div>
  );
}

function RequestCard({ request }: { request: NonNullable<CustomerAppOverview['request']> }) {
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
    <Card>
      <div className="flex items-start gap-3.5">
        <span className="ca-pulse mt-1.5 size-3 shrink-0 rounded-full bg-[#3b82f6]" />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold">{t('customerApp.request.title')}</p>
          <p className="mt-0.5 text-[13.5px] text-(--muted)">
            {t('customerApp.request.text')}
            {request.createdAt ? ` · ${request.createdAt}` : ''}
          </p>
          {request.services.length ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {request.services.map((s) => (
                <Chip key={s} tone="brand">
                  {s}
                </Chip>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void cancel()}
        className="ca-press mt-4 w-full rounded-[14px] bg-(--card-2) py-2.5 text-[14px] font-semibold text-[#f43f5e] disabled:opacity-50"
      >
        {t('customerApp.request.cancel')}
      </button>
    </Card>
  );
}

function RateCard({ orders }: { orders: CustomerAppOverview['orders'] }) {
  const { t, go } = useApp();
  return (
    <section>
      <SectionTitle>{t('customerApp.rate.section')}</SectionTitle>
      <Card className="py-2">
        {orders.map((o, i) => (
          <div key={o.orderNumber}>
            {i > 0 ? <Divider /> : null}
            <Row
              onClick={() => go(`o/${o.orderNumber}`)}
              before={<IconBadge icon={Star} tone="amber" size={42} />}
              title={t('customerApp.order.title', { number: o.orderNumber })}
              subtitle={t('customerApp.rate.ask')}
              chevron
            />
          </div>
        ))}
      </Card>
    </section>
  );
}

