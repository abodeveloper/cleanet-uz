import { useCallback, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Newspaper } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { customerAppApi, type CustomerAppAnnouncement } from '@/modules/customer-app';
import { overviewKey } from './orders';
import { dayLabel, haptic, useApp, useBackButton } from './shared';
import { Card, Chip, FloatingAction, NotFoundState, PrimaryButton, Reveal, ScreenSkeleton } from './ui';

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

/** «Aksiya · 30-noyabrgacha» — tur va muddat bitta belgida. */
function KindChip({ a, glass }: { a: CustomerAppAnnouncement; glass?: boolean }) {
  const { t, locale } = useApp();
  const kind = t(`customerApp.news.${a.kind}`);
  const label = a.endsAt
    ? `${kind} · ${t('customerApp.news.until', { date: dayLabel(a.endsAt, locale) })}`
    : kind;
  const chip = <Chip tone="brand">{label}</Chip>;
  // Rasm ustida — oq taglikda (rangli fon rasmga qo'shilib ketmasin).
  return glass ? <span className="inline-flex rounded-full bg-white">{chip}</span> : chip;
}

function Cover({ a, className }: { a: CustomerAppAnnouncement; className: string }) {
  const src = mediaUrl(a.photo);
  return src ? (
    <img src={src} alt="" className={`${className} object-cover`} />
  ) : (
    <div className={`${className} flex items-center justify-center`} style={{ background: 'var(--accent-soft)' }}>
      <Newspaper className="size-10 text-(--accent)" aria-hidden />
    </div>
  );
}

/**
 * Bosh sahifadagi «Yangiliklar» karuseli — rahbar «E'lonlar» da yozgani,
 * qadalgani birinchi. Karta bosilsa e'lon sahifasi, tugma — buyurtma formasi.
 */
export function NewsFeature({ canOrder }: { canOrder: boolean }) {
  const { t, go, webApp } = useApp();
  const { data } = useAnnouncements();
  if (!data?.length) return null;
  return (
    <section>
      <div className="flex items-end justify-between gap-3 px-1 pb-3">
        <h2 className="text-[20px] font-extrabold tracking-tight">{t('customerApp.news.title')}</h2>
        {data.length > 1 ? (
          <button type="button" onClick={() => go('news')} className="shrink-0 text-[13.5px] font-bold text-(--accent)">
            {`${t('customerApp.seeAll')} (${data.length})`}
          </button>
        ) : null}
      </div>
      <div className="ca-scroll -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2">
        {data.map((a) => (
          <div key={a.id} className={(data.length > 1 ? 'w-[82%]' : 'w-full') + ' shrink-0 snap-center'}>
            <Card className="overflow-hidden p-0">
              <button
                type="button"
                className="ca-press block w-full text-left"
                onClick={() => {
                  haptic(webApp, 'select');
                  go(`news/${a.id}`);
                }}
              >
                <div className="relative">
                  <Cover a={a} className="h-36 w-full" />
                  <span className="absolute left-3 top-3">
                    <KindChip a={a} glass />
                  </span>
                </div>
                <div className="px-4 pb-1 pt-3">
                  <p className="text-[16px] font-extrabold leading-snug">{a.title}</p>
                  {a.body ? (
                    <p className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-(--muted)">{a.body}</p>
                  ) : null}
                </div>
              </button>
              <div className="px-4 pb-4 pt-2">
                {a.button === 'order' && canOrder ? (
                  <PrimaryButton className="h-11 w-auto px-4 text-[14.5px]" onClick={() => go(orderPath(a))}>
                    {t('customerApp.news.order')}
                  </PrimaryButton>
                ) : a.button !== 'none' ? (
                  <PrimaryButton variant="soft" className="h-11 w-auto px-4 text-[14.5px]" onClick={() => go(`news/${a.id}`)}>
                    {t('customerApp.news.details')}
                  </PrimaryButton>
                ) : null}
              </div>
            </Card>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Hamma amaldagi e'lonlar ro'yxati (`/news`). */
export function NewsScreen() {
  const { t, go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data } = useAnnouncements();
  if (!data) return <ScreenSkeleton />;
  if (!data.length) {
    return (
      <NotFoundState
        title={t('customerApp.news.empty')}
        action={{ label: t('customerApp.news.back'), onClick: () => go() }}
      />
    );
  }
  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 pb-16 pt-[var(--ca-hero-top,1.5rem)]">
      <h1 className="px-1 text-[26px] font-extrabold tracking-tight">{t('customerApp.news.title')}</h1>
      {data.map((a, i) => (
        <Reveal key={a.id} delay={Math.min(i, 4) * 60}>
          <Card className="overflow-hidden p-0" onClick={() => go(`news/${a.id}`)}>
            <Cover a={a} className="h-40 w-full" />
            <div className="space-y-1.5 px-4 py-3">
              <KindChip a={a} />
              <p className="text-[16px] font-extrabold leading-snug">{a.title}</p>
              {a.body ? <p className="line-clamp-2 text-[13.5px] text-(--muted)">{a.body}</p> : null}
            </div>
          </Card>
        </Reveal>
      ))}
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

  if (isError) {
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

  return (
    <div className="pb-32">
      <Cover a={data} className="h-60 w-full" />
      <div className="mx-auto max-w-lg space-y-3 px-5 pt-5">
        <KindChip a={data} />
        <h1 className="text-[24px] font-extrabold leading-tight tracking-tight">{data.title}</h1>
        {data.body ? (
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-(--text)">{data.body}</p>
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
