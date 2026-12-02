import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, Check, ChevronRight, CreditCard, Globe, Hand, Headset, MessageCircle, Package, Share2, Star, Users, Wallet, type LucideIcon } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { SceneIllustration } from '@/components/illustrations';
import { WelcomeCard } from './sign-in';
import {
  CUSTOMER_APP_CANCEL_REASONS,
  customerAppApi,
  type CustomerAppCancelReason,
  type CustomerAppActiveOrder,
  type CustomerAppCatalogService,
  type CustomerAppOverview,
} from '@/modules/customer-app';
import { StageScene } from './art';
import { BasketCalculator } from './calculator';
import { useCatalog } from './info';
import { CourierCard, overviewKey } from './orders';
import { FamilyCardLine } from './family';
import { useLanguagePicker } from './language';
import { LIVE_REFRESH, Retry, backToChat, haptic, money, useApp, type T } from './shared';
import {
  BottomSheet,
  BrandLogo,
  Card,
  Chip,
  Divider,
  Hero,
  IconBadge,
  Reveal,
  Row,
  ScreenSkeleton,
  SectionTitle,
} from './ui';
import { NewsFeature } from './news';
import { KabinetArt } from './kabinet-art';

/**
 * Bosh sahifa — mijozning birinchi savoli «buyurtmam qayerda?» tepada,
 * jonli sahna bilan; keyin kelayotgan haydovchi, to'lov, ishlar, narx va
 * baholar (2026-11-22, foydalanuvchi bilan kelishilgan maket).
 */
export function HomeTab() {
  const { t, locale, guest } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    ...LIVE_REFRESH,
  });
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toRate = data.orders.filter((o) => o.canRate);
  const canOrder = data.ordering && !data.request;
  const [first, ...rest] = data.active;
  const couriers = data.active.filter((o) => o.courier);

  return (
    <div className="pb-32">
      <Hero className="pb-24">
        <HomeHeader data={data} />
      </Hero>
      {/* Tartib (egasi bilan kelishilgan, 2026-12-01): shior slaydlari → plitkalar →
          qarz → faol buyurtma. «Xizmatlar va narxlar», «Ishlarimiz», «Biz qanday
          ishlaymiz» — «Xizmatlar» bo'limida: bosh sahifa 12 blokli «tarqoq» edi. */}
      <div className="relative z-10 mx-auto -mt-16 max-w-lg space-y-4 px-4">
        <Reveal>
          <HomeSlides data={data} canOrder={canOrder} />
        </Reveal>
        <Reveal delay={40}>
          <QuickTiles canOrder={canOrder} active={data.active.length} />
        </Reveal>
        <Reveal delay={60}>
          <AccountRow data={data} />
        </Reveal>
        {/* Mehmonga alohida «Kiring» kartasi YO'Q — u bosh sahifada kirishni zo'rlab
            taklif qilardi (egasi, 2026-12-01). Kirish «Buyurtmalarim» plitkasi orqali. */}
        {guest || data.viewer?.family ? null : (
          <WelcomeCard name={data.customer.fullName.split(' ')[0] ?? ''} orders={data.orders.length} />
        )}
        {first ? (
          <Reveal delay={80}>
            <ActiveOrderCard order={first} />
          </Reveal>
        ) : null}
        {couriers.map((o) => (
          <Reveal key={`c${o.orderNumber}`} delay={90}>
            <CourierCard courier={o.courier!} orderNumber={o.orderNumber} />
          </Reveal>
        ))}
        {rest.length ? (
          <Reveal delay={100}>
            <OtherActive orders={rest} />
          </Reveal>
        ) : null}
        {data.request ? (
          <Reveal delay={110}>
            <RequestCard request={data.request} phone={data.company.phone} />
          </Reveal>
        ) : null}
        {toRate.length ? (
          <Reveal delay={120}>
            <RateCard orders={toRate} />
          </Reveal>
        ) : null}
        {/* Aksiya va yangiliklar — o'z bo'limida; tepadagi slaydlar bilan aralashmaydi
            (egasi: «aksiyalar bu umuman boshqa tema», 2026-12-01). */}
        <Reveal delay={125}>
          <NewsFeature canOrder={canOrder} />
        </Reveal>
        {data.ratings ? (
          <Reveal delay={180}>
            <RatingsCard ratings={data.ratings} />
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

/** Sarlavhadagi dumaloq tugma — yashil fon ustida och shaffof doira. */
function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="ca-press relative flex size-[38px] shrink-0 items-center justify-center rounded-full text-white"
      style={{ background: 'rgba(255,255,255,.18)' }}
    >
      {children}
    </button>
  );
}

function HeaderChip({ Icon, text }: { Icon: LucideIcon; text: string }) {
  return (
    <p
      className="mt-6 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold text-white"
      style={{ background: 'rgba(255,255,255,.16)' }}
    >
      <Icon className="size-3.5 shrink-0" />
      <span className="truncate">{text}</span>
    </p>
  );
}

function HomeHeader({ data }: { data: CustomerAppOverview }) {
  const { t, webApp, go, guest, family } = useApp();
  const lang = useLanguagePicker();
  const g = guest
    ? { text: t('customerApp.greet.guest'), Icon: Hand }
    : greeting(t, data.customer.fullName.split(' ')[0] ?? '', data.active.length);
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
        {/* Til va aloqa — mehmonga ham (eng kerakli ikki narsa «Profil» ichida
            yashirin turmasin, egasi 2026-12-01). Uchta tugma 38px: uzun korxona
            nomiga joy qolsin. */}
        <div className="flex shrink-0 items-center gap-2">
          <HeaderButton
            label={t('customerApp.me.language')}
            onClick={() => {
              haptic(webApp, 'tap');
              lang.open();
            }}
          >
            <Globe className="size-[18px]" />
          </HeaderButton>
          <HeaderButton
            label={t('customerApp.me.contact')}
            onClick={() => {
              haptic(webApp, 'tap');
              go('contact');
            }}
          >
            <Headset className="size-[18px]" />
          </HeaderButton>
        {guest ? null : (
        <HeaderButton
          onClick={() => {
            haptic(webApp, 'tap');
            go('messages');
          }}
          label={t('customerApp.messages.bell', { count: data.unreadMessages ?? 0 })}
        >
          <Bell className="size-[18px]" />
          {data.unreadMessages ? (
            <span
              className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-extrabold text-white"
              style={{ background: '#e5484d', boxShadow: '0 0 0 2px var(--accent)' }}
            >
              {data.unreadMessages > 9 ? '9+' : data.unreadMessages}
            </span>
          ) : null}
        </HeaderButton>
        )}
        </div>
      </div>
      {lang.sheet}
      {/* Bitta belgi. Yaqinning kartasida — kimning kartasi va «O'zimnikiga
          qaytish» (salom o'rnida; ikkalasi birga chiqib, bir ism ikki marta
          ko'rinardi — egasi 2026-12-02). */}
      {family ? (
        <FamilyCardLine
          data={data}
          fallback={<HeaderChip Icon={Users} text={t('customerApp.family.viewing', { name: data.customer.fullName })} />}
        />
      ) : (
        <HeaderChip Icon={g.Icon} text={g.text} />
      )}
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
      {/* Rasm kartada nafas olsin: tepadagi qator va ostidagi sarlavhadan
          teng joy (yopishib turgani foydalanuvchiga yoqmagan). */}
      <StageScene order={order} className="mx-auto mb-4 mt-3 max-w-[280px]" />
      <h2 className="text-[21px] font-extrabold leading-tight tracking-tight">{order.statusTitle}</h2>
      <p className="mt-1 text-[14px] leading-snug text-(--muted)">{order.statusHint}</p>
      {/* Xodim so'ragan oldindan to'lov — to'lash buyurtma ichida (bot bilan bitta havola). */}
      {order.advancePay ? (
        <div className="mt-3 flex items-center gap-2.5 rounded-[12px] bg-(--bg) px-3.5 py-2.5 text-[13.5px] font-semibold">
          <CreditCard className="size-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="min-w-0 flex-1">
            {t('customerApp.pay.advanceAsked', { amount: money(t, order.advancePay.amount) })}
          </span>
          <ChevronRight className="size-4 shrink-0 text-(--muted)" />
        </div>
      ) : null}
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
type Slide = { key: string; kicker?: string; title: string; text?: string; art: React.ReactNode; to: string };

/**
 * Tepadagi shior slaydlari — korxonaning O'Z, doim turadigan reklama karuseli
 * (Mavsumdagi «… bilan oson — buyurtma bering» kabi). Aksiya/e'lon EMAS: ular
 * pastda «Yangiliklar»da (egasi: «aksiyalar bu umuman boshqa tema», 2026-12-01;
 * birinchi urinishda banner e'lonlardan qilingan edi — rad etildi). Slayd faqat
 * korxonaga TO'G'RI gapni aytadi: «olib ketamiz» — sexi borga, «narxini biling» —
 * narxi borga. Birinchisi — korxona shiori. 5 soniyada aylanadi, barmoq tekkanda
 * to'xtaydi, «kamroq harakat» sozlamasida aylanmaydi.
 */
function HomeSlides({ data, canOrder }: { data: CustomerAppOverview; canOrder: boolean }) {
  const { t, go, webApp } = useApp();
  const { data: catalog } = useCatalog();
  const orderTo = canOrder ? 'new' : 'prices';
  const priced = [...(catalog?.workshop ?? []), ...(catalog?.onSite ?? [])].some((s) => s.price);
  const slides: Slide[] = [
    {
      key: 'slogan',
      // Kicker — faqat korxonaning o'z tagline'i. «{{company}} bilan oson» uzun
      // nomda «Cleanet gilam yuvish…» bo'lib kesilardi (egasi 2026-12-02).
      kicker: data.brand?.tagline ?? undefined,
      title: data.brand?.slogan ?? t('customerApp.sloganDefault'),
      text: t('customerApp.slides.sloganText'),
      art: <KabinetArt name="banner-slogan" className="size-[150px]" fallback={<SceneIllustration scene="customerDone" item="carpet" blob={false} className="w-[150px]" />} />,
      to: orderTo,
    },
    ...(catalog?.workshop.length
      ? [{
          key: 'pickup',
          title: t('customerApp.slides.pickupTitle'),
          text: t('customerApp.slides.pickupText'),
          art: <KabinetArt name="banner-pickup" className="size-[150px]" fallback={<SceneIllustration scene="customerOnWay" item="carpet" blob={false} className="w-[150px]" />} />,
          to: orderTo,
        }]
      : []),
    ...(priced
      ? [{
          key: 'price',
          title: t('customerApp.slides.priceTitle'),
          text: t('customerApp.slides.priceText'),
          art: <KabinetArt name="banner-price" className="size-[150px]" fallback={<SceneIllustration scene="customerReceived" item="carpet" blob={false} className="w-[150px]" />} />,
          to: 'prices',
        }]
      : []),
    {
      key: 'notify',
      title: t('customerApp.slides.notifyTitle'),
      text: t('customerApp.slides.notifyText'),
      art: <KabinetArt name="banner-notify" className="size-[150px]" fallback={<SceneIllustration scene="customerReady" item="carpet" blob={false} className="w-[150px]" />} />,
      to: 'orders',
    },
  ];
  const [active, setActive] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const touchedAt = useRef(0);
  const settle = useRef(0);
  const holding = useRef(false);
  const count = slides.length;
  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      const el = strip.current;
      if (!el || Date.now() - touchedAt.current < 8000) return;
      const step = el.clientWidth;
      const next = (Math.round(el.scrollLeft / step) + 1) % count;
      el.scrollTo({ left: next * step, behavior: 'smooth' });
    }, 5000);
    return () => window.clearInterval(id);
  }, [count]);
  return (
    <section>
      <div
        ref={strip}
        className="ca-scroll flex snap-x snap-mandatory overflow-x-auto rounded-[24px] shadow-(--shadow)"
        onPointerDown={() => (touchedAt.current = Date.now())}
        onTouchStart={() => (holding.current = true)}
        onTouchEnd={() => (holding.current = false)}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.min(count - 1, Math.round(el.scrollLeft / el.clientWidth));
          setActive(i);
          // Android WebView'da `smooth` aylantirish snap bilan ba'zan yarim yo'lda
          // to'xtaydi — ikki slayd yarmidan ko'rinardi. Aylantirish tingach
          // eng yaqin slaydga to'g'rilaymiz.
          window.clearTimeout(settle.current);
          settle.current = window.setTimeout(() => {
            const off = el.scrollLeft - i * el.clientWidth;
            if (!holding.current && Math.abs(off) > 2) el.scrollTo({ left: i * el.clientWidth });
          }, 200);
        }}
      >
        {slides.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              go(s.to);
            }}
            className="relative flex h-[168px] w-full shrink-0 snap-center flex-col items-start justify-center overflow-hidden px-5 text-left"
            style={{ background: 'color-mix(in srgb, var(--accent) 11%, var(--card))' }}
          >
            <span
              className="pointer-events-none absolute -right-8 top-1/2 size-[170px] -translate-y-1/2 rounded-full"
              style={{ background: 'color-mix(in srgb, var(--accent) 9%, var(--card))' }}
              aria-hidden
            />
            <span className="relative z-10 max-w-[58%]">
              {s.kicker ? (
                <span className="mb-1.5 line-clamp-1 text-[12.5px] font-semibold text-(--muted)">{s.kicker}</span>
              ) : null}
              <span
                className="line-clamp-3 text-[21px] font-black leading-[1.12] tracking-tight"
                style={{ color: 'color-mix(in srgb, var(--accent) 72%, #000)' }}
              >
                {s.title}
              </span>
              {s.text ? (
                <span
                  className="mt-2 line-clamp-2 text-[13.5px] font-medium leading-snug"
                  style={{ color: 'color-mix(in srgb, var(--accent) 30%, var(--muted))' }}
                >
                  {s.text}
                </span>
              ) : null}
            </span>
            <span className="absolute -right-1 bottom-0 flex items-end" aria-hidden>
              {s.art}
            </span>
          </button>
        ))}
      </div>
      {count > 1 ? (
        <div className="flex justify-center gap-1.5 pt-2.5" aria-hidden>
          {slides.map((s, i) => (
            <span
              key={s.key}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{ width: i === active ? 18 : 6, background: i === active ? 'var(--accent)' : 'var(--line)' }}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Asosiy yo'llar — bosh sahifaning yuragi. Mavsum ilovasi faqat MISOL edi (egasi:
 * «aynan shunday qilma, o'zing kreativ qil», 2026-12-01): bizda plitka shunchaki
 * tugma emas, mijozning savoliga javob ham beradi — «bugun olib ketasizmi?»,
 * «nechtasi jarayonda?», «qancha turadi?». Katta karta — korxona rangida (sahifadagi
 * yagona to'liq rangli joy). Rasm — tayyor 3D rasm (`KabinetArt`), u qo'shilguncha
 * chizilgan sahna. Buyurtma berib bo'lmasa — faqat ikki kichik plitka.
 */
function QuickTiles({ canOrder, active }: { canOrder: boolean; active: number }) {
  const { t, go, webApp, family } = useApp();
  const { data: catalog } = useCatalog();
  const open = (path: string) => () => {
    haptic(webApp, 'tap');
    go(path);
  };
  // «Bugun olib ketamiz» — faqat sex kalendari ANIQ ruxsat bersa (eski serverda yo'q).
  const pickup = catalog?.workshop.length ? catalog.pickup : undefined;
  const orderHint = pickup?.canToday
    ? t('customerApp.tiles.orderToday')
    : pickup?.canTomorrow
      ? t('customerApp.tiles.orderTomorrow')
      : t('customerApp.tiles.orderHint');
  // Xizmatlar SONI — «eng arzon narx» turli birlikda (dona, kg, m²) chiqib tushunarsiz edi.
  const services = new Set([...(catalog?.workshop ?? []), ...(catalog?.onSite ?? [])].map((s) => s.name)).size;
  return (
    <div className="space-y-3">
      {canOrder ? (
        <button
          type="button"
          onClick={open('new')}
          className="ca-press relative flex h-[132px] w-full flex-col items-start justify-start overflow-hidden rounded-[24px] p-4 text-left text-white shadow-(--shadow)"
          style={{ background: 'linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 70%, #000))' }}
        >
          <span className="pointer-events-none absolute -right-10 -top-14 size-48 rounded-full bg-white/10" aria-hidden />
          <span className="pointer-events-none absolute -bottom-16 right-16 size-32 rounded-full bg-white/[0.07]" aria-hidden />
          <span className="relative z-10 block text-[21px] font-extrabold leading-tight tracking-tight">
            {t('customerApp.tiles.order')}
          </span>
          {/* Chip + ✓ o'rniga oddiy jumla: va'da tilida, ikki qatorgacha
              («Bugun olib ketamiz» chipi quruq edi — egasi 2026-12-02). */}
          <span className="relative z-10 mt-1.5 line-clamp-2 max-w-[58%] text-[14px] font-medium leading-snug text-white/85">
            {orderHint}
          </span>
          <span className="absolute -bottom-1 right-1 flex items-end">
            <KabinetArt
              name="tile-order"
              className="size-[128px]"
              fallback={<SceneIllustration scene="customerOnWay" item="carpet" blob={false} className="w-[150px]" />}
            />
          </span>
        </button>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Tile
          // Yaqinning kartasida «Buyurtmalarim» yolg'on — uniki.
          title={family ? t('customerApp.tabs.orders') : t('customerApp.tiles.orders')}
          // Mehmonga ham betaraf qator: «kiring» chaqirig'i plitkada emas, ichkarida
          // (egasi 2026-12-02 — plitka mehmon holatidan kelib chiqmasin).
          line={active ? t('customerApp.tiles.ordersActive', { count: active }) : t('customerApp.tiles.ordersNone')}
          strong={active > 0}
          onClick={open('orders')}
          art={
            <KabinetArt
              name="tile-orders"
              className="size-[88px]"
              fallback={<SceneIllustration scene="customerReady" item="carpet" blob={false} className="w-[118px]" />}
            />
          }
        />
        <Tile
          title={t('customerApp.tiles.services')}
          line={services ? t('customerApp.tiles.servicesCount', { count: services }) : t('customerApp.tiles.servicesHint')}
          onClick={open('prices')}
          art={
            <KabinetArt
              name="tile-services"
              className="size-[88px]"
              fallback={<SceneIllustration scene="customerWashing" item="carpet" blob={false} className="w-[118px]" />}
            />
          }
        />
      </div>
    </div>
  );
}

function Tile({
  title,
  line,
  strong,
  art,
  onClick,
}: {
  title: string;
  line: string;
  /** Satr korxona rangida — e'tibor kerak (faol buyurtma bor). */
  strong?: boolean;
  art: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ca-press relative flex h-[132px] flex-col items-start justify-start overflow-hidden rounded-[22px] bg-(--card) p-3.5 text-left shadow-(--shadow)"
    >
      <span className="relative z-10 text-[16px] font-extrabold leading-tight tracking-tight">{title}</span>
      <span
        className={cn('relative z-10 mt-1 text-[12.5px] leading-snug', strong ? 'font-bold text-(--accent)' : 'font-medium text-(--muted)')}
      >
        {line}
      </span>
      <span className="absolute -bottom-1 right-0 flex items-end">{art}</span>
    </button>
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
  return <BasketCalculator services={services} canOrder={canOrder} />;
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

function RequestCard({
  request,
  phone,
}: {
  request: NonNullable<CustomerAppOverview['request']>;
  phone: string | null;
}) {
  const { t, webApp, locale, go } = useApp();
  const qc = useQueryClient();
  // Bekor qilish — pastdan chiqadigan BITTA oyna: savol, ixtiyoriy sabab va
  // tugma. Ilgari avval tizim oynasi, keyin karta o'zi savolga aylanardi.
  const [cancelOpen, setCancelOpen] = useState(false);
  const items = request.items?.length ? request.items : request.services.map((name) => ({ name, detail: null }));
  type Line = { label: string; value: string; sub?: string | null };
  const rows: Line[] = [
    ...items.map((it, i) => ({ label: i === 0 ? t('customerApp.request.service') : '', value: it.name, sub: it.detail })),
    ...(request.when
      ? [{ label: request.mode === 'on_site' ? t('customerApp.request.visitWhen') : t('customerApp.request.pickupWhen'), value: request.when }]
      : []),
    ...(request.address ? [{ label: t('customerApp.request.address'), value: request.address }] : []),
  ];

  // Kim nima yuborgani aniq qatorlarda (yolg'iz «Gilam» chipi va «Bugun 16:17»
  // tushunarsiz edi); operator ishlamasa — QACHON qo'ng'iroq qilishi.
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3.5">
        <SceneIllustration scene="heroOperator" blob={false} className="w-[92px] shrink-0" />
        <div className="min-w-0 flex-1">
          <Chip tone="brand">
            <span className="ca-pulse size-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
            {t('customerApp.request.status')}
          </Chip>
          <p className="mt-1.5 text-[16.5px] font-extrabold leading-snug">
            {request.nextCall ?? t('customerApp.request.text')}
          </p>
          {request.createdAt ? (
            <p className="mt-0.5 text-[12.5px] text-(--muted)">{t('customerApp.request.sent', { when: request.createdAt })}</p>
          ) : null}
        </div>
      </div>
      {rows.length ? (
        <div className="mt-3.5 rounded-[14px] bg-(--card-2) px-3.5 py-1">
          {rows.map((r, i) => (
            <div key={`${r.label}-${r.value}-${i}`}>
              {i > 0 && r.label ? <div className="h-px bg-(--line)" /> : null}
              <div className={cn('flex items-baseline justify-between gap-3 text-[14px]', r.label || i === 0 ? 'pt-2.5' : 'pt-1', 'pb-2.5')}>
                <span className="shrink-0 text-(--muted)">{r.label}</span>
                <span className="min-w-0 text-right">
                  <span className="block font-semibold">{r.value}</span>
                  {r.sub ? <span className="block text-[12.5px] text-(--muted)">{r.sub}</span> : null}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {request.canEdit === false ? (
        <p className="mt-3 rounded-[12px] bg-(--card-2) px-3 py-2 text-[12.5px] leading-snug text-(--muted)">
          {t('customerApp.request.locked')}
        </p>
      ) : null}
      <div
        className={cn(
          'mt-3 grid gap-2',
          [phone, request.canEdit].filter(Boolean).length === 2 ? 'grid-cols-3' : phone || request.canEdit ? 'grid-cols-2' : 'grid-cols-1',
        )}
      >
        {request.canEdit ? (
          <button
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              go(`new?edit=${request.id}`);
            }}
            className="ca-press flex h-11 items-center justify-center rounded-[14px] text-[13.5px] font-bold text-(--accent)"
            style={{ background: 'var(--accent-soft)' }}
          >
            {t('customerApp.request.edit')}
          </button>
        ) : null}
        {phone ? (
          <a
            href={`tel:${phone}`}
            onClick={() => haptic(webApp, 'tap')}
            className="ca-press flex h-11 items-center justify-center rounded-[14px] text-[14px] font-bold text-(--accent)"
            style={{ background: 'var(--accent-soft)' }}
          >
            {t('customerApp.quick.call')}
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => {
            haptic(webApp, 'tap');
            setCancelOpen(true);
          }}
          className="ca-press h-11 rounded-[14px] bg-(--card-2) text-[14px] font-semibold text-(--danger)"
        >
          {phone ? t('customerApp.request.cancelShort') : t('customerApp.request.cancel')}
        </button>
      </div>
      {cancelOpen ? (
        <CancelRequestSheet
          onClose={() => setCancelOpen(false)}
          onConfirm={async (reason) => {
            await customerAppApi.cancelRequest(request.id);
            // Sabab ixtiyoriy — yiqilsa ham so'rov allaqachon bekor.
            if (reason) await customerAppApi.cancelReason(request.id, reason).catch(() => undefined);
            haptic(webApp, 'success');
            await qc.invalidateQueries({ queryKey: overviewKey(locale) });
          }}
        />
      ) : null}
    </Card>
  );
}

/**
 * «So'rovni bekor qilasizmi?» — pastdan chiqadigan oyna. Sabab IXTIYORIY:
 * tanlamasdan ham bekor qilinadi (majburiy savol mijozni to'xtatardi).
 */
export function CancelRequestSheet({
  onClose,
  onConfirm,
}: {
  onClose: () => void;
  onConfirm: (reason: CustomerAppCancelReason | null) => Promise<void>;
}) {
  const { t, webApp } = useApp();
  const [reason, setReason] = useState<CustomerAppCancelReason | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await onConfirm(reason);
    } catch {
      haptic(webApp, 'error');
      setBusy(false);
    }
  };
  return (
    <BottomSheet onClose={onClose}>
        <p className="px-1 text-[17px] font-extrabold">{t('customerApp.request.cancelConfirm')}</p>
        <p className="px-1 pb-2 pt-0.5 text-[13px] leading-snug text-(--muted)">{t('customerApp.request.cancelAsk')}</p>
        <div>
          {CUSTOMER_APP_CANCEL_REASONS.map((r, i) => {
            const on = reason === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  haptic(webApp, 'tap');
                  setReason(on ? null : r);
                }}
                className={cn(
                  'ca-press flex w-full items-center justify-between gap-3 px-1 py-3 text-left text-[15px]',
                  i > 0 && 'border-t border-(--line)',
                  on ? 'font-bold' : 'font-medium',
                )}
              >
                {t(`customerApp.request.cancelReasons.${r}`)}
                {on ? (
                  <span className="flex size-6 items-center justify-center rounded-full text-white" style={{ background: 'var(--accent)' }}>
                    <Check className="size-3.5" strokeWidth={3.5} />
                  </span>
                ) : (
                  <span className="size-6 rounded-full" style={{ boxShadow: 'inset 0 0 0 2px var(--line)' }} />
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="ca-press h-12 rounded-[14px] bg-(--card-2) text-[15px] font-semibold disabled:opacity-50"
          >
            {t('customerApp.request.cancelBack')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="ca-press h-12 rounded-[14px] text-[15px] font-bold text-white disabled:opacity-60"
            style={{ background: 'var(--danger)' }}
          >
            {t('customerApp.request.cancelSubmit')}
          </button>
        </div>
    </BottomSheet>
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
