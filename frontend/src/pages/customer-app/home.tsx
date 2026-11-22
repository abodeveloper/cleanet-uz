import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Hand, MapPin, MessageCircle, Navigation, Package, Phone, Share2, Star, Wallet } from 'lucide-react';
import { buildMapLink } from '@/lib/map-utils';
import { mediaUrl } from '@/lib/media-url';
import {
  customerAppApi,
  type CustomerAppActiveOrder,
  type CustomerAppCatalog,
  type CustomerAppCatalogService,
  type CustomerAppOverview,
} from '@/modules/customer-app';
import { PriceCalculator, ServiceArt, StageScene } from './art';
import { useCatalog } from './info';
import { CourierCard, overviewKey } from './orders';
import { LIVE_REFRESH, Retry, backToChat, confirmAsk, haptic, money, useApp, type T } from './shared';
import {
  BrandLogo,
  Card,
  Chip,
  Divider,
  Hero,
  IconBadge,
  PrimaryButton,
  Reveal,
  Row,
  ScreenSkeleton,
  SectionTitle,
} from './ui';
import { HowWeWork, WorksFeature } from './works';

/**
 * Bosh sahifa — mijozning birinchi savoli «buyurtmam qayerda?» tepada,
 * jonli sahna bilan; keyin kelayotgan haydovchi, to'lov, ishlar, narx va
 * baholar (2026-11-22, foydalanuvchi bilan kelishilgan maket).
 */
export function HomeTab() {
  const { t, locale } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    ...LIVE_REFRESH,
  });
  const { data: catalog } = useCatalog();
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toRate = data.orders.filter((o) => o.canRate);
  const works = catalog?.portfolio ?? [];
  const canOrder = data.ordering && !data.request;
  const [first, ...rest] = data.active;
  const couriers = data.active.filter((o) => o.courier);

  return (
    <div className="pb-32">
      <Hero className="pb-24">
        <HomeHeader data={data} />
      </Hero>
      <div className="relative z-10 mx-auto -mt-16 max-w-lg space-y-4 px-4">
        {first ? (
          <Reveal>
            <ActiveOrderCard order={first} />
          </Reveal>
        ) : null}
        {couriers.map((o) => (
          <Reveal key={`c${o.orderNumber}`} delay={60}>
            <CourierCard courier={o.courier!} orderNumber={o.orderNumber} />
          </Reveal>
        ))}
        {rest.length ? (
          <Reveal delay={80}>
            <OtherActive orders={rest} />
          </Reveal>
        ) : null}
        {data.request ? (
          <Reveal delay={90}>
            <RequestCard request={data.request} />
          </Reveal>
        ) : null}
        <Reveal delay={100}>
          <AccountRow data={data} />
        </Reveal>
        {!first && !data.request && canOrder ? (
          <Reveal delay={110}>
            <StartCard />
          </Reveal>
        ) : null}
        {toRate.length ? (
          <Reveal delay={120}>
            <RateCard orders={toRate} />
          </Reveal>
        ) : null}
        {catalog && [...catalog.workshop, ...catalog.onSite].length ? (
          <Reveal delay={130}>
            <ServicesShowcase services={[...catalog.workshop, ...catalog.onSite]} canOrder={canOrder} />
          </Reveal>
        ) : null}
        {works.length ? (
          <Reveal delay={140}>
            <WorksFeature works={works} />
          </Reveal>
        ) : null}
        {catalog?.workshop.length ? (
          <Reveal delay={150}>
            <HowWeWork />
          </Reveal>
        ) : null}
        {catalog ? (
          <Reveal delay={160}>
            <CalculatorCard services={[...catalog.workshop, ...catalog.onSite]} canOrder={canOrder} />
          </Reveal>
        ) : null}
        {data.ratings ? (
          <Reveal delay={180}>
            <RatingsCard ratings={data.ratings} />
          </Reveal>
        ) : null}
        {catalog ? (
          <Reveal delay={190}>
            <PlaceCard contact={catalog.contact} />
          </Reveal>
        ) : null}
        <Reveal delay={200}>
          <AskCard botLink={data.company.botLink ?? null} />
        </Reveal>
        {data.company.botLink ? (
          <Reveal delay={210}>
            <ShareCard botLink={data.company.botLink} company={data.company.name} />
          </Reveal>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Sarlavha ustidagi qator — mijozga FOYDALI gap: faol buyurtmasi bo'lsa
 * nechtaligi, bo'lmasa oddiy salom. Vaqtga qarab «Xayrli tong» rad etilgan
 * (kechasi kirgan mijozga ma'nosiz).
 */
function greeting(t: T, name: string, active: number) {
  return active
    ? { text: t('customerApp.greet.active', { name, count: active }), Icon: Package }
    : { text: t('customerApp.greet.hello', { name }), Icon: Hand };
}

function HomeHeader({ data }: { data: CustomerAppOverview }) {
  const { t, webApp } = useApp();
  const g = greeting(t, data.customer.fullName.split(' ')[0] ?? '', data.active.length);
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <BrandLogo
            name={data.company.name}
            src={mediaUrl(data.company.logoUrl)}
            kind={data.brand?.logo ?? 'auto'}
          />
        </span>
        {data.company.phone ? (
          <a
            href={`tel:${data.company.phone}`}
            onClick={() => haptic(webApp, 'tap')}
            aria-label={t('customerApp.call')}
            className="ca-press flex size-10 shrink-0 items-center justify-center rounded-full bg-white/18 text-white"
            style={{ background: 'rgba(255,255,255,.18)' }}
          >
            <Phone className="size-[18px]" />
          </a>
        ) : null}
      </div>
      {/* Uch qavat, har biri o'z joyida: salom — kichik belgi, shior — 2 qatorgacha,
          tavsif — 2 qatorgacha. Uzun matn sig'masa kesiladi, sarlavha ezilmaydi. */}
      <p
        className="mt-6 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold text-white"
        style={{ background: 'rgba(255,255,255,.16)' }}
      >
        <g.Icon className="size-3.5 shrink-0" />
        <span className="truncate">{g.text}</span>
      </p>
      <h1 className="mt-3 line-clamp-2 text-[23px] font-extrabold leading-[1.2] tracking-tight text-balance text-white">
        {data.brand?.slogan ?? t('customerApp.sloganDefault')}
      </h1>
      {data.brand?.tagline ? (
        <p className="mt-1.5 line-clamp-2 text-[14px] leading-snug text-white/80">{data.brand.tagline}</p>
      ) : null}
    </div>
  );
}

/**
 * Bosqichlar — chiziqlar va ostida faqat JORIY qadam nomi va keyingisi.
 * Har chiziq ostiga nom yozilganda tor ekranda so'z o'rtasidan bo'linardi.
 */
export function StageSteps({ stages }: { stages: CustomerAppActiveOrder['stages'] }) {
  const { t } = useApp();
  const idx = stages.findIndex((s) => s.state === 'current');
  const current = idx >= 0 ? stages[idx] : null;
  const next = idx >= 0 ? stages[idx + 1] : null;
  return (
    <div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((s, i) => (
          <span
            key={i}
            className="h-1.5 rounded-full"
            style={{
              background:
                s.state === 'done'
                  ? 'var(--accent)'
                  : s.state === 'current'
                    ? 'linear-gradient(90deg, var(--accent) 55%, var(--card-2) 55%)'
                    : 'var(--card-2)',
            }}
          />
        ))}
      </div>
      {current ? (
        <p className="mt-2 flex items-center justify-between gap-2 text-[12.5px]">
          <span className="font-bold text-(--accent)">
            {t('customerApp.stage.of', { n: idx + 1, total: stages.length })} · {current.title}
          </span>
          {next ? <span className="truncate text-(--muted)">{t('customerApp.stage.next', { title: next.title })}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

function ActiveOrderCard({ order }: { order: CustomerAppActiveOrder }) {
  const { t, go } = useApp();
  return (
    <Card onClick={() => go(`o/${order.orderNumber}`)} className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-(--muted)">
          {t('customerApp.order.title', { number: order.orderNumber })}
          {order.itemCount ? ` · ${t('customerApp.order.itemsShort', { count: order.itemCount })}` : ''}
        </p>
        {order.schedule ? (
          <Chip tone="brand">
            <CalendarClock className="size-3.5" />
            {order.schedule.value}
          </Chip>
        ) : null}
      </div>
      <StageScene order={order} className="mx-auto mt-1 max-w-[300px]" />
      <h2 className="mt-1 text-[21px] font-extrabold leading-tight tracking-tight">{order.statusTitle}</h2>
      <p className="mt-1 text-[14px] leading-snug text-(--muted)">{order.statusHint}</p>
      {order.stages.length ? (
        <div className="mt-4">
          <StageSteps stages={order.stages} />
        </div>
      ) : null}
    </Card>
  );
}

function OtherActive({ orders }: { orders: CustomerAppActiveOrder[] }) {
  const { t, go } = useApp();
  return (
    <Card className="px-4 py-1.5">
      {orders.map((o, i) => (
        <div key={o.orderNumber}>
          {i > 0 ? <Divider /> : null}
          <Row
            onClick={() => go(`o/${o.orderNumber}`)}
            title={t('customerApp.order.title', { number: o.orderNumber })}
            subtitle={o.statusTitle}
            after={o.remaining > 0 ? <span className="text-[14px] font-bold tabular-nums">{money(t, o.remaining)}</span> : null}
            chevron
          />
        </div>
      ))}
    </Card>
  );
}

/** Hisob — bitta qator: qarz bo'lsa «To'lash», bo'lmasa topshirilganda to'lanadigani. */
function AccountRow({ data }: { data: CustomerAppOverview }) {
  const { t, go } = useApp();
  const { debt, debtDue, openDue, canPayOnline, debtOverdueDays } = data.account;
  const debtOrder = [...data.orders].reverse().find((o) => o.closed && o.remaining > 0);
  if (debt <= 0 && openDue <= 0) return null;
  const isDebt = debt > 0;
  const overdue = isDebt && debtOverdueDays ? debtOverdueDays : null;
  return (
    <Card
      className="flex items-center gap-3 p-4"
      style={overdue ? { boxShadow: 'inset 0 0 0 1.5px var(--danger), var(--shadow)' } : undefined}
    >
      <IconBadge icon={Wallet} tone={isDebt ? 'red' : 'brand'} size={44} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-(--muted)">
          {overdue ? (
            <>
              {t('customerApp.account.debt')}
              <Chip tone="danger">{t('customerApp.order.overdue')}</Chip>
            </>
          ) : isDebt
              ? debtDue
                ? t('customerApp.home.debtUntil', { due: debtDue })
                : t('customerApp.account.debt')
              : t('customerApp.account.openDueTitle')}
        </p>
        <p className="text-[21px] font-extrabold leading-tight tracking-tight tabular-nums">
          {money(t, isDebt ? debt : openDue)}
        </p>
        <p className="text-[12px] leading-snug text-(--muted)">
          {overdue && debtDue
            ? t('customerApp.home.overdueDays', { due: debtDue, days: overdue })
            : !isDebt
              ? t('customerApp.account.openDueHint')
              : null}
        </p>
      </div>
      {isDebt && canPayOnline && debtOrder ? (
        <button
          type="button"
          onClick={() => go(`o/${debtOrder.orderNumber}`)}
          className="ca-press rounded-[14px] px-4 py-2.5 text-[14.5px] font-bold text-white"
          style={{ background: 'var(--accent)' }}
        >
          {t('customerApp.quick.pay')}
        </button>
      ) : null}
    </Card>
  );
}

/** Faol buyurtma yo'q — bitta aniq amal. */
function StartCard() {
  const { t, go, webApp } = useApp();
  return (
    <Card className="p-4">
      <p className="text-[17px] font-extrabold">{t('customerApp.promo.title')}</p>
      <p className="mt-1 text-[13.5px] text-(--muted)">{t('customerApp.promo.text')}</p>
      <PrimaryButton
        className="mt-3 h-12"
        onClick={() => {
          haptic(webApp, 'tap');
          go('new');
        }}
      >
        {t('customerApp.newOrder.cta')}
      </PrimaryButton>
    </Card>
  );
}

/** Narxni oldindan bilish — xizmatlar orasidan tanlab (faqat narxi borlar). */
export function CalculatorCard({
  services,
  canOrder,
}: {
  services: CustomerAppCatalogService[];
  canOrder: boolean;
}) {
  const { t, go, webApp } = useApp();
  // `both` xizmati ikkala ro'yxatda bor — id bo'yicha bir marta.
  const priced = [...new Map(services.filter((s) => s.rate).map((s) => [s.id, s])).values()].slice(0, 4);
  const [id, setId] = useState(priced[0]?.id);
  const current = priced.find((s) => s.id === id) ?? priced[0];
  if (!current) return null;
  return (
    <Card className="p-4">
      <p className="text-[17px] font-extrabold">{t('customerApp.calc.title')}</p>
      {priced.length > 1 ? (
        <div className="ca-scroll -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {priced.map((s) => {
            const on = s.id === current.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  haptic(webApp, 'select');
                  setId(s.id);
                }}
                className="ca-press flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[13.5px] font-semibold"
                style={on ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card-2)' }}
              >
                <ServiceArt name={s.name} size={28} />
                {s.name}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="mt-3">
        <PriceCalculator key={current.id} service={current} />
      </div>
      {canOrder ? (
        <PrimaryButton className="mt-3 h-12" onClick={() => go(`new?service=${current.id}`)}>
          {t('customerApp.newOrder.cta')}
        </PrimaryButton>
      ) : null}
    </Card>
  );
}

/** Baholar — faqat o'rtacha va soni (boshqa mijozning ismi va izohi ko'rsatilmaydi). */
function RatingsCard({ ratings }: { ratings: { avg: number; count: number } }) {
  const { t } = useApp();
  const full = Math.round(ratings.avg);
  return (
    <Card className="flex items-center gap-4 p-4">
      <p className="text-[34px] font-extrabold leading-none tracking-tight tabular-nums">
        {String(ratings.avg.toFixed(1)).replace('.', ',')}
      </p>
      <div>
        <p className="flex gap-0.5" aria-label={`${ratings.avg} / 5`}>
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className="size-4"
              style={s <= full ? { fill: '#f2a516', color: '#f2a516' } : { color: 'var(--card-2)', fill: 'var(--card-2)' }}
            />
          ))}
        </p>
        <p className="mt-1 text-[13px] text-(--muted)">{t('customerApp.ratings.count', { count: ratings.count })}</p>
      </div>
    </Card>
  );
}

/**
 * Xizmatlarimiz — vitrina: rasm, nomi, tavsifi va narxi; bosilsa shu xizmat
 * tanlangan buyurtma formasi. Bir xil xizmat ikki ro'yxatda bo'lsa bir marta.
 */
function ServicesShowcase({ services, canOrder }: { services: CustomerAppCatalogService[]; canOrder: boolean }) {
  const { t, go, webApp } = useApp();
  const list = [...new Map(services.map((s) => [s.id, s])).values()].slice(0, 8);
  return (
    <section>
      <div className="flex items-end justify-between gap-3 px-1 pb-3">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight">{t('customerApp.services.title')}</h2>
          <p className="mt-0.5 text-[13.5px] text-(--muted)">{t('customerApp.services.lead')}</p>
        </div>
        <button type="button" onClick={() => go('prices')} className="shrink-0 text-[13.5px] font-bold text-(--accent)">
          {t('customerApp.seeAll')}
        </button>
      </div>
      <div className="ca-scroll -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2">
        {list.map((sv) => (
          <button
            key={sv.id}
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              go(canOrder ? `new?service=${sv.id}` : 'prices');
            }}
            className="ca-press flex w-[46%] shrink-0 snap-start flex-col items-start rounded-[16px] bg-(--card) p-3.5 text-left shadow-(--shadow)"
          >
            <ServiceArt name={sv.name} size={48} />
            <span className="mt-2.5 line-clamp-2 text-[14.5px] font-bold leading-tight">{sv.name}</span>
            {sv.description ? (
              <span className="mt-1 line-clamp-2 text-[12px] leading-snug text-(--muted)">{sv.description}</span>
            ) : null}
            <span className="mt-auto pt-2 text-[13.5px] font-extrabold text-(--accent)">
              {sv.price ?? t('customerApp.prices.byAgreement')}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Biz qayerdamiz — ish vaqti, hozir ochiqmi, qo'ng'iroq va yo'nalish. */
function PlaceCard({ contact }: { contact: CustomerAppCatalog['contact'] }) {
  const { t, webApp, go } = useApp();
  if (!contact.address && !contact.location && !contact.hours && !contact.phone) return null;
  const route = contact.location ? buildMapLink(contact.location.lat, contact.location.lng) : null;
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <IconBadge icon={MapPin} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-extrabold">{t('customerApp.place.title')}</p>
          {contact.address ? <p className="mt-0.5 text-[13.5px] leading-snug text-(--muted)">{contact.address}</p> : null}
          {contact.openNow !== null || contact.hours ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px]">
              {contact.openNow !== null ? (
                <span className="font-bold" style={{ color: contact.openNow ? 'var(--success)' : 'var(--danger)' }}>
                  {contact.openNow ? t('customerApp.contact.openNow') : t('customerApp.contact.closedNow')}
                </span>
              ) : null}
              {contact.hours ? <span className="text-(--muted)">{contact.hours}</span> : null}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {contact.phone ? (
          <a
            href={`tel:${contact.phone}`}
            onClick={() => haptic(webApp, 'tap')}
            className="ca-press flex items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[14px] font-bold text-white"
            style={{ background: 'var(--accent)' }}
          >
            <Phone className="size-4" />
            {t('customerApp.call')}
          </a>
        ) : null}
        {route ? (
          <button
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              if (webApp.openLink) webApp.openLink(route);
              else window.open(route, '_blank');
            }}
            className="ca-press flex items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[14px] font-bold text-(--accent)"
            style={{ background: 'var(--accent-soft)' }}
          >
            <Navigation className="size-4" />
            {t('customerApp.contact.route')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => go('contact')}
            className="ca-press rounded-[12px] py-2.5 text-[14px] font-bold text-(--accent)"
            style={{ background: 'var(--accent-soft)' }}
          >
            {t('customerApp.me.contact')}
          </button>
        )}
      </div>
    </Card>
  );
}

/**
 * Do'stlarga tavsiya — Telegram'ning ulashish oynasi, havola korxona botiga.
 * Mukofot va'da qilinmaydi (bunday dastur tizimda yo'q).
 */
function ShareCard({ botLink, company }: { botLink: string; company: string }) {
  const { t, webApp } = useApp();
  const share = () => {
    haptic(webApp, 'tap');
    const url = `https://t.me/share/url?url=${encodeURIComponent(botLink)}&text=${encodeURIComponent(
      t('customerApp.share.message', { company }),
    )}`;
    if (webApp.openTelegramLink) webApp.openTelegramLink(url);
    else window.open(url, '_blank');
  };
  return (
    <button
      type="button"
      onClick={share}
      className="ca-press flex w-full items-center gap-3 rounded-[16px] bg-(--card) p-4 text-left shadow-(--shadow)"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px]" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
        <Share2 className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{t('customerApp.share.title')}</span>
        <span className="block text-[12.5px] text-(--muted)">{t('customerApp.share.text')}</span>
      </span>
    </button>
  );
}

/** «Savol berish» — botdagi suhbatga qaytadi (alohida chat ATAYLAB yo'q). */
export function AskCard({ botLink }: { botLink: string | null }) {
  const { t, webApp } = useApp();
  void botLink;
  const open = () => backToChat(webApp);
  return (
    <button
      type="button"
      onClick={open}
      className="ca-press flex w-full items-center gap-3 rounded-[16px] p-4 text-left"
      style={{ background: 'var(--accent-soft)' }}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-(--card) text-(--accent)">
        <MessageCircle className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{t('customerApp.ask.title')}</span>
        <span className="block text-[12.5px] text-(--muted)">{t('customerApp.ask.text')}</span>
      </span>
    </button>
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
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <span className="ca-pulse mt-1.5 size-3 shrink-0 rounded-full" style={{ background: 'var(--accent)' }} />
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
        className="ca-press mt-3 w-full rounded-[14px] bg-(--card-2) py-2.5 text-[14px] font-semibold text-(--danger) disabled:opacity-50"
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
      <Card className="px-4 py-1.5">
        {orders.map((o, i) => (
          <div key={o.orderNumber}>
            {i > 0 ? <Divider /> : null}
            <Row
              onClick={() => go(`o/${o.orderNumber}`)}
              before={<IconBadge icon={Star} tone="amber" size={40} />}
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
