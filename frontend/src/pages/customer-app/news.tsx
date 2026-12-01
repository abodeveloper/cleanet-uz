import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgePercent, CalendarDays, Clock, Sparkles, Timer, type LucideIcon } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppAnnouncement } from '@/modules/customer-app';
import { ServiceArt } from './art';
import { overviewKey } from './orders';
import { dayLabel, haptic, useApp, useBackButton } from './shared';
import { Card, FloatingAction, Hero, NotFoundState, PrimaryButton, Reveal, ScreenSkeleton } from './ui';

const announcementsKey = (locale: string) => ['customer-app', 'announcements', locale] as const;

function useAnnouncements() {
  const { locale } = useApp();
  return useQuery({
    queryKey: announcementsKey(locale),
    queryFn: () => customerAppApi.announcements(locale),
    staleTime: 2 * 60_000,
  });
}

function orderPath(a: CustomerAppAnnouncement): string {
  const service = a.service ? `service=${a.service.id}&` : '';
  return `new?${service}ann=${a.id}`;
}

/**
 * Tur — o'z ikonkasi va rangi: aksiya — qizil (chegirma), yangilik — korxona
 * rangi, ish tartibi — vazmin. Rang faqat belgida, karta oq qoladi.
 */
const KIND: Record<CustomerAppAnnouncement['kind'], { icon: LucideIcon; color: string; soft: string }> = {
  promo: {
    icon: BadgePercent,
    color: 'var(--danger)',
    soft: 'color-mix(in srgb, var(--danger) 9%, var(--card))',
  },
  news: { icon: Sparkles, color: 'var(--accent)', soft: 'var(--accent-soft)' },
  notice: { icon: Clock, color: 'var(--muted)', soft: 'var(--card-2)' },
};

/** Aksiyadagi chegirma — sarlavha yoki matndagi «20%» / «20 foiz». */
function discountOf(a: CustomerAppAnnouncement): string | null {
  if (a.kind !== 'promo') return null;
  const m = `${a.title} ${a.body}`.match(/(\d{1,2})\s?(?:%|foiz|фоиз|процент|percent)/i);
  return m ? `−${m[1]}%` : null;
}

/** Toshkent kalendari bo'yicha necha kun qoldi (0 — bugun oxirgi kun). */
function daysLeft(endsAt: string | null): number | null {
  if (!endsAt) return null;
  const day = (v: Date) => {
    const d = new Date(v.getTime() + 5 * 3_600_000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };
  return Math.round((day(new Date(endsAt)) - day(new Date())) / 86_400_000);
}

function KindPill({ a }: { a: CustomerAppAnnouncement }) {
  const { t } = useApp();
  const k = KIND[a.kind];
  const Icon = k.icon;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-bold shadow-sm"
      style={{ color: k.color === 'var(--muted)' ? '#4b5b6b' : k.color }}
    >
      <Icon className="size-3.5" aria-hidden />
      {t(`customerApp.news.${a.kind}`)}
    </span>
  );
}

/** «2 kun qoldi» — oxirgi kunlarda qizil (shoshiling degan signal). */
function CountdownPill({ a, onImage }: { a: CustomerAppAnnouncement; onImage?: boolean }) {
  const { t } = useApp();
  const left = daysLeft(a.endsAt);
  if (left === null || left < 0) return null;
  const urgent = left <= 1;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold',
        onImage && 'shadow-sm',
      )}
      style={
        urgent
          ? { background: 'var(--danger)', color: '#fff' }
          : onImage
            ? { background: '#fff', color: '#0f2233' }
            : { background: 'var(--card-2)', color: 'var(--text)' }
      }
    >
      <Timer className="size-3.5" aria-hidden />
      {left === 0 ? t('customerApp.news.lastDay') : t('customerApp.news.daysLeft', { count: left })}
    </span>
  );
}

/** «−20%» — aksiya stikeri rasm burchagida. */
function DiscountSticker({ a, big }: { a: CustomerAppAnnouncement; big?: boolean }) {
  const d = discountOf(a);
  if (!d) return null;
  return (
    <span
      className={cn(
        'flex -rotate-6 items-center justify-center rounded-full font-black tracking-tight text-white shadow-lg ring-4 ring-white',
        big ? 'size-[4.5rem] text-[22px]' : 'size-14 text-[17px]',
      )}
      style={{ background: 'var(--danger)' }}
    >
      {d}
    </span>
  );
}

/**
 * Muqova: korxona rasmi; rasm bo'lmasa — xizmat buyumining chizilgan rasmi
 * tur rangidagi yumshoq fonda (bo'sh kulrang quti yoki yolg'iz ikonka emas).
 */
function Cover({ a, className, artSize = 104 }: { a: CustomerAppAnnouncement; className: string; artSize?: number }) {
  const src = mediaUrl(a.photo);
  if (src) return <img src={src} alt="" className={cn(className, 'object-cover')} />;
  const k = KIND[a.kind];
  const Icon = k.icon;
  return (
    <div className={cn(className, 'relative flex items-center justify-center overflow-hidden')} style={{ background: k.soft }}>
      <Icon className="absolute -right-6 -top-6 size-36 opacity-[0.07]" style={{ color: k.color }} aria-hidden />
      {a.service ? (
        <ServiceArt name={a.service.name} kind={a.service.kind} size={artSize} />
      ) : (
        <Icon className="size-14" style={{ color: k.color }} aria-hidden />
      )}
    </div>
  );
}

/** Bitta e'lon kartasi — karusel ham, «Hammasi» ro'yxati ham shu. */
function NewsCard({ a, canOrder }: { a: CustomerAppAnnouncement; canOrder: boolean }) {
  const { t, go, webApp } = useApp();
  const open = () => {
    haptic(webApp, 'select');
    go(`news/${a.id}`);
  };
  const order = a.button === 'order' && canOrder;
  return (
    <article className="overflow-hidden rounded-[18px] bg-(--card) shadow-(--shadow)">
      <button type="button" className="ca-press block w-full text-left" onClick={open}>
        <div className="relative">
          <Cover a={a} className="h-44 w-full" />
          <span className="absolute left-3 top-3">
            <KindPill a={a} />
          </span>
          <span className="absolute right-3 top-3">
            <DiscountSticker a={a} />
          </span>
          <span className="absolute bottom-3 left-3">
            <CountdownPill a={a} onImage />
          </span>
        </div>
        <div className="px-4 pt-3.5">
          <p className="line-clamp-2 text-[17px] font-extrabold leading-snug tracking-tight">{a.title}</p>
          {a.body ? (
            <p className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-(--muted)">{a.body}</p>
          ) : null}
        </div>
      </button>
      <div className="flex items-center gap-2 px-4 pb-4 pt-3">
        {order ? (
          <PrimaryButton className="h-11 flex-1 text-[15px]" onClick={() => go(orderPath(a))}>
            {t('customerApp.news.order')}
          </PrimaryButton>
        ) : null}
        <button
          type="button"
          onClick={open}
          className={cn(
            'ca-press flex h-11 items-center justify-center gap-1.5 rounded-[14px] text-[14.5px] font-bold',
            order ? 'w-11 shrink-0' : 'flex-1',
          )}
          style={{ background: 'var(--card-2)', color: 'var(--text)' }}
          aria-label={t('customerApp.news.details')}
        >
          {order ? null : t('customerApp.news.details')}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </article>
  );
}

/**
 * Bosh sahifa BANNERI — korxona e'lonlari tepada, katta va o'zi aylanadi.
 * Ilgari e'lonlar sahifa o'rtasidagi «Yangiliklar» karuselida turardi, tepada esa
 * faqat yashil fon va shior — egasi Mavsum ilovasini ko'rsatib «uziga tortuvchi
 * narsa yo'q, tarqoq» degan (2026-12-01). E'lon bo'lmasa banner yo'q — shior qoladi.
 * O'zi aylanishi: 5 soniya; barmoq tekkanda to'xtaydi; «kamroq harakat» sozlamasida yo'q.
 */
export function HomeBanner({ items }: { items: CustomerAppAnnouncement[] }) {
  const { t, go, webApp } = useApp();
  const [active, setActive] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const touchedAt = useRef(0);
  const many = items.length > 1;
  useEffect(() => {
    if (!many) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      const el = strip.current;
      if (!el || Date.now() - touchedAt.current < 8000) return;
      const step = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth;
      const next = (Math.round(el.scrollLeft / (step + 12)) + 1) % items.length;
      el.scrollTo({ left: next * (step + 12), behavior: 'smooth' });
    }, 5000);
    return () => window.clearInterval(id);
  }, [many, items.length]);
  return (
    <section>
      <div
        ref={strip}
        className="ca-scroll -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4"
        onPointerDown={() => (touchedAt.current = Date.now())}
        onScroll={(e) => {
          const el = e.currentTarget;
          const card = el.firstElementChild as HTMLElement | null;
          if (!card) return;
          setActive(Math.min(items.length - 1, Math.round(el.scrollLeft / (card.offsetWidth + 12))));
        }}
      >
        {items.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => {
              haptic(webApp, 'select');
              go(`news/${a.id}`);
            }}
            className="ca-press relative block h-[172px] w-full shrink-0 snap-center overflow-hidden rounded-[22px] text-left shadow-(--shadow)"
          >
            <BannerFace a={a} />
          </button>
        ))}
      </div>
      {many ? (
        <div className="flex items-center justify-between px-1 pt-2.5">
          <span className="w-16" />
          <span className="flex gap-1.5" aria-hidden>
            {items.map((a, i) => (
              <span
                key={a.id}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{ width: i === active ? 18 : 6, background: i === active ? 'var(--accent)' : 'var(--line)' }}
              />
            ))}
          </span>
          <button type="button" onClick={() => go('news')} className="w-16 text-right text-[13px] font-bold text-(--accent)">
            {t('customerApp.seeAll')}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Banner yuzi. Rasmli e'lon — rasm butun bannerda, sarlavha pastda qora soya ustida.
 * Rasmsiz — chapda sarlavha, o'ngda buyum rasmi tur rangidagi fonda (Mavsum bannerlari
 * kabi: matn chapda, rasm o'ngda).
 */
function BannerFace({ a }: { a: CustomerAppAnnouncement }) {
  const src = mediaUrl(a.photo);
  const k = KIND[a.kind];
  const Icon = k.icon;
  if (src) {
    return (
      <>
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
        <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/65 to-transparent" />
        <span className="absolute left-3 top-3">
          <KindPill a={a} />
        </span>
        <span className="absolute right-3 top-3">
          <DiscountSticker a={a} />
        </span>
        <span className="absolute inset-x-4 bottom-3.5 line-clamp-2 text-[18px] font-extrabold leading-snug tracking-tight text-white">
          {a.title}
        </span>
      </>
    );
  }
  return (
    <span className="absolute inset-0 flex items-center gap-2 pl-4 pr-3" style={{ background: k.soft }}>
      <span className="min-w-0 flex-1">
        <KindPill a={a} />
        <span className="mt-2.5 line-clamp-3 block text-[19px] font-extrabold leading-[1.2] tracking-tight">
          {a.title}
        </span>
        <span className="mt-2 block">
          <CountdownPill a={a} onImage />
        </span>
      </span>
      <span className="relative flex shrink-0 items-center justify-center">
        {a.service ? (
          <ServiceArt name={a.service.name} kind={a.service.kind} size={112} />
        ) : (
          <Icon className="size-20 opacity-80" style={{ color: k.color }} aria-hidden />
        )}
        <span className="absolute -right-1 -top-2">
          <DiscountSticker a={a} />
        </span>
      </span>
    </span>
  );
}

/** Bosh sahifa uchun e'lonlar (banner) — bitta so'rov, keshdan. */
export function useHomeAnnouncements() {
  return useAnnouncements().data ?? [];
}

/**
 * Bosh sahifadagi «Yangiliklar» karuseli — rahbar «E'lonlar» da yozgani,
 * qadalgani birinchi; ostida nuqtalar (nechta va qaysi biri).
 */
export function NewsFeature({ canOrder }: { canOrder: boolean }) {
  const { t, go } = useApp();
  const { data } = useAnnouncements();
  const [active, setActive] = useState(0);
  if (!data?.length) return null;
  const many = data.length > 1;
  return (
    <section>
      <div className="flex items-end justify-between gap-3 px-1 pb-3">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight">{t('customerApp.news.title')}</h2>
          <p className="mt-0.5 text-[13.5px] text-(--muted)">{t('customerApp.news.lead')}</p>
        </div>
        {many ? (
          <button type="button" onClick={() => go('news')} className="shrink-0 text-[13.5px] font-bold text-(--accent)">
            {`${t('customerApp.seeAll')} (${data.length})`}
          </button>
        ) : null}
      </div>
      <div
        className="ca-scroll -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1"
        onScroll={(e) => {
          const el = e.currentTarget;
          const card = el.firstElementChild as HTMLElement | null;
          if (!card) return;
          setActive(Math.min(data.length - 1, Math.round(el.scrollLeft / (card.offsetWidth + 12))));
        }}
      >
        {data.map((a) => (
          <div key={a.id} className={(many ? 'w-[86%]' : 'w-full') + ' shrink-0 snap-center'}>
            <NewsCard a={a} canOrder={canOrder} />
          </div>
        ))}
      </div>
      {many ? (
        <div className="flex justify-center gap-1.5 pt-2.5" aria-hidden>
          {data.map((a, i) => (
            <span
              key={a.id}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: i === active ? 18 : 6,
                background: i === active ? 'var(--accent)' : 'var(--line)',
              }}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Hamma amaldagi e'lonlar ro'yxati (`/news`). */
export function NewsScreen() {
  const { t, locale, go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data } = useAnnouncements();
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (!data) return <ScreenSkeleton />;
  if (!data.length) {
    return (
      <NotFoundState
        title={t('customerApp.news.empty')}
        action={{ label: t('customerApp.news.back'), onClick: () => go() }}
      />
    );
  }
  const canOrder = Boolean(overview?.ordering && !overview.request);
  return (
    <div className="pb-16">
      <Hero className="pb-16 pt-[var(--ca-hero-top,2rem)]">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.news.title')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.news.countLead', { count: data.length })}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-4 px-4">
        {data.map((a, i) => (
          <Reveal key={a.id} delay={Math.min(i, 4) * 60}>
            <NewsCard a={a} canOrder={canOrder} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/**
 * E'lon sahifasi (`/news/:id`) — botdagi «Batafsil» ham shu yerga. Ochilishi
 * «ko'rdi» bo'lib yoziladi (mehmon sanalmaydi).
 */
export function NewsDetailScreen() {
  const { id = '' } = useParams<{ id: string }>();
  const { t, locale, go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data, isError } = useQuery({
    queryKey: ['customer-app', 'announcement', id, locale],
    queryFn: () => customerAppApi.announcement(id, locale),
    retry: false,
  });
  useEffect(() => {
    if (/^[0-9a-f-]{36}$/i.test(id)) void customerAppApi.announcementSeen(id);
  }, [id]);
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });

  // Bor ma'lumot fondagi yangilash yiqilsa ham qoladi — «topilmadi» faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) {
    return (
      <NotFoundState
        title={t('customerApp.news.notFound')}
        text={t('customerApp.news.notFoundText')}
        action={{ label: t('customerApp.news.back'), onClick: () => go() }}
      />
    );
  }
  if (!data) return <ScreenSkeleton />;
  const canOrder = data.button === 'order' && Boolean(overview?.ordering && !overview.request);
  const period = data.endsAt
    ? t('customerApp.news.period', { from: dayLabel(data.startsAt, locale), to: dayLabel(data.endsAt, locale) })
    : t('customerApp.news.fromOnly', { from: dayLabel(data.startsAt, locale) });

  return (
    <div className="pb-32">
      <div className="relative">
        <Cover a={data} className="h-72 w-full" artSize={150} />
        <span className="absolute right-4 top-[calc(var(--ca-hero-top,1rem)+0.25rem)]">
          <DiscountSticker a={data} big />
        </span>
      </div>
      <div className="relative z-10 mx-auto -mt-6 max-w-lg space-y-4 rounded-t-[24px] bg-(--bg) px-5 pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <KindPill a={data} />
          <CountdownPill a={data} />
        </div>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{data.title}</h1>
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-xl"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <CalendarDays className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] text-(--muted)">{t('customerApp.news.valid')}</p>
              <p className="text-[15px] font-bold">{period}</p>
            </div>
          </div>
          {data.service ? (
            <div className="flex items-center gap-3 border-t border-(--line) pt-3">
              <span
                className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl"
                style={{ background: 'var(--card-2)' }}
              >
                <ServiceArt name={data.service.name} kind={data.service.kind} size={34} />
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] text-(--muted)">{t('customerApp.news.service')}</p>
                <p className="text-[15px] font-bold">{data.service.name}</p>
              </div>
            </div>
          ) : null}
        </Card>
        {data.body ? (
          <p className="whitespace-pre-line text-[15.5px] leading-relaxed text-(--text)">{data.body}</p>
        ) : null}
      </div>
      {canOrder ? (
        <FloatingAction>
          <PrimaryButton onClick={() => go(orderPath(data))}>
            {data.service
              ? t('customerApp.news.orderService', { service: data.service.name })
              : t('customerApp.news.order')}
          </PrimaryButton>
        </FloatingAction>
      ) : null}
    </div>
  );
}
