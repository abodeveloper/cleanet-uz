import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Clock3 } from 'lucide-react';
import { ArticleCover } from '@/components/articles/ArticleCover';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppArticle, type CustomerAppArticleCard } from '@/modules/customer-app';
import { ServiceArt } from './art';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { dayLabel, haptic, useApp, useBackButton } from './shared';
import { Hero, NotFoundState, PrimaryButton, Reveal, ScreenSkeleton } from './ui';

/** Bosh sahifada shuncha maqola: bittasi katta, qolgani ostida qator. */
const HOME_COUNT = 3;

function useArticles() {
  const { locale } = useApp();
  return useQuery({
    queryKey: ['customer-app', 'articles', locale],
    queryFn: () => customerAppApi.articles(locale),
    staleTime: 5 * 60_000,
  });
}

function Minutes({ a }: { a: CustomerAppArticleCard }) {
  const { t } = useApp();
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-(--muted)">
      <Clock3 className="size-3.5" aria-hidden />
      {t('customerApp.articles.minutes', { count: a.minutes })}
    </span>
  );
}

function useOpen() {
  const { go, webApp } = useApp();
  return (id: string) => {
    haptic(webApp, 'select');
    go(`articles/${id}`);
  };
}

/** Birinchisi katta rasm bilan, qolganlari ostida qator (egasi «A» chizmani tanlagan, 2026-12-24). */
function ArticleStack({ items }: { items: CustomerAppArticleCard[] }) {
  const open = useOpen();
  const [first, ...rest] = items;
  return (
    <div className="overflow-hidden rounded-[18px] bg-(--card) shadow-(--shadow)">
      <button type="button" className="ca-press block w-full text-left" onClick={() => open(first.id)}>
        <ArticleCover article={first} big className="h-[190px] w-full" />
        <span className="block space-y-1.5 p-4">
          <span className="block text-[19px] font-extrabold leading-snug tracking-tight">{first.title}</span>
          {first.summary ? (
            <span className="line-clamp-2 text-[14px] leading-snug text-(--muted)">{first.summary}</span>
          ) : null}
          <Minutes a={first} />
        </span>
      </button>
      {rest.map((a) => (
        <button
          key={a.id}
          type="button"
          className="ca-press flex w-full items-center gap-3.5 border-t border-(--line) p-4 text-left"
          onClick={() => open(a.id)}
        >
          <ArticleCover article={a} className="h-[68px] w-[92px] shrink-0 rounded-xl" />
          <span className="min-w-0 space-y-1">
            <span className="line-clamp-2 text-[15px] font-bold leading-snug">{a.title}</span>
            <Minutes a={a} />
          </span>
        </button>
      ))}
    </div>
  );
}

/** Bosh sahifadagi «Foydali maslahatlar» — aksiyalardan alohida; maqola yo'q bo'lsa chizilmaydi. */
export function ArticlesFeature() {
  const { t, go } = useApp();
  const { data } = useArticles();
  if (!data?.length) return null;
  return (
    <section>
      <div className="flex items-end justify-between gap-3 px-1 pb-3">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight">{t('customerApp.articles.title')}</h2>
          <p className="mt-0.5 text-[13.5px] text-(--muted)">{t('customerApp.articles.lead')}</p>
        </div>
        {data.length > HOME_COUNT ? (
          <button type="button" onClick={() => go('articles')} className="shrink-0 text-[13.5px] font-bold text-(--accent)">
            {`${t('customerApp.seeAll')} (${data.length})`}
          </button>
        ) : null}
      </div>
      <ArticleStack items={data.slice(0, HOME_COUNT)} />
    </section>
  );
}

/** Hamma maqolalar (`/articles`). */
export function ArticlesScreen() {
  const { t, go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data } = useArticles();
  if (!data) return <ScreenSkeleton />;
  if (!data.length) {
    return <NotFoundState title={t('customerApp.articles.empty')} action={{ label: t('customerApp.news.back'), onClick: back }} />;
  }
  return (
    <div className="pb-16">
      <Hero className="pb-16 pt-[var(--ca-hero-top,2rem)]">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.articles.title')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.articles.lead')}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
        <Reveal>
          <ArticleStack items={data} />
        </Reveal>
      </div>
    </div>
  );
}

/**
 * Qismlar: hammasi sarlavhali bo'lsa raqamlanadi («5 ta qoida»); aks holda oddiy
 * matn — sarlavhasiz gapga raqam qo'yilsa ro'yxat noto'g'ri sanalgandek ko'rinardi.
 */
function Sections({ a }: { a: CustomerAppArticle }) {
  const numbered = a.sections.length > 1 && a.sections.every((s) => s.title);
  return (
    <div className={numbered ? 'space-y-5' : 'space-y-6'}>
      {a.sections.map((s, i) => (
        <section key={i} className="flex gap-3.5">
          {numbered ? (
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-[15px] font-bold"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              aria-hidden
            >
              {i + 1}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            {s.title ? (
              <h2 className={cn('font-bold leading-snug', numbered ? 'pt-1 text-[16.5px]' : 'text-[19px] tracking-tight')}>
                {s.title}
              </h2>
            ) : null}
            {s.text ? (
              <p
                className={cn(
                  'whitespace-pre-line leading-relaxed',
                  s.title && (numbered ? 'mt-0.5' : 'mt-1.5'),
                  numbered ? 'text-[15px] text-(--muted)' : 'text-[15.5px]',
                )}
              >
                {s.text}
              </p>
            ) : null}
            {s.photo ? (
              <img src={mediaUrl(s.photo) ?? ''} alt={s.title} loading="lazy" className="mt-3 w-full rounded-[18px]" />
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Maqola sahifasi (`/articles/:id`) — botdagi «O'qish» ham shu yerga; ochilishi «o'qidi» bo'lib yoziladi. */
export function ArticleScreen() {
  const { id = '' } = useParams<{ id: string }>();
  const { t, locale, go } = useApp();
  const navigate = useNavigate();
  const direct = useLocation().key === 'default';
  const back = useCallback(() => (direct ? go() : navigate(-1)), [direct, go, navigate]);
  useBackButton(back);
  const open = useOpen();
  const { data: a, isError } = useQuery({
    queryKey: ['customer-app', 'article', id, locale],
    queryFn: () => customerAppApi.article(id, locale),
    retry: false,
  });
  const { data: all } = useArticles();
  const { data: catalog } = useCatalog();
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  useEffect(() => {
    if (/^[0-9a-f-]{36}$/i.test(id)) void customerAppApi.articleSeen(id).catch(() => undefined);
    // «Yana o'qing» dan keyingi maqola tepasidan boshlansin.
    window.scrollTo(0, 0);
  }, [id]);

  if (isError && !a) {
    return (
      <NotFoundState
        title={t('customerApp.articles.notFound')}
        text={t('customerApp.articles.notFoundText')}
        action={{ label: t('customerApp.news.back'), onClick: () => go() }}
      />
    );
  }
  if (!a) return <ScreenSkeleton />;
  const canOrder = Boolean(overview?.ordering && !overview.request);
  // «Olib ketamiz» — faqat shu xizmat sexda qilinsa (joyida yuvishda va'da yolg'on bo'lardi).
  const inWorkshop = catalog?.workshop.find((x) => x.id === a.service?.id);
  const service = inWorkshop ?? catalog?.onSite.find((x) => x.id === a.service?.id);
  // Maqola BUYUM haqida: turi ko'p bo'lsa («Gilam (Ipak)», «Gilam (Oddiy)») bittasi
  // oldindan tanlanmaydi — mijoz so'ramagan, boshqa narxdagi tur ketib qolardi.
  const single =
    !service?.groupKey ||
    [...(catalog?.workshop ?? []), ...(catalog?.onSite ?? [])].every((x) => x.id === service.id || x.groupKey !== service.groupKey);
  const itemName = (service?.itemName ?? a.service?.name ?? '').replace(/\s*\([^)]*\)\s*$/, '');
  // Avval shu xizmat haqidagisi, bo'lmasa eng yangisi.
  const others = (all ?? []).filter((x) => x.id !== a.id);
  const next = others.find((x) => a.service && x.service?.id === a.service.id) ?? others[0];

  return (
    <div className="pb-16">
      <ArticleCover article={a} big className="h-[245px] w-full" />
      <article className="relative z-10 mx-auto -mt-6 max-w-lg space-y-5 rounded-t-[24px] bg-(--bg) px-5 pt-6">
        <div className="space-y-2.5">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{a.title}</h1>
          <div className="flex items-center gap-4 text-[13px] text-(--muted)">
            {a.publishedAt ? <span>{dayLabel(a.publishedAt, locale)}</span> : null}
            <Minutes a={a} />
          </div>
        </div>
        {a.summary ? <p className="text-[15.5px] leading-relaxed">{a.summary}</p> : null}
        <Sections a={a} />
        {canOrder ? (
          <div className="rounded-[18px] bg-(--card) p-4 shadow-(--shadow)">
            {a.service ? (
              <div className="mb-3.5 flex items-center gap-3">
                <ServiceArt name={itemName} kind={a.service.kind} size={52} />
                <div className="min-w-0">
                  <p className="text-[16px] font-bold">{itemName}</p>
                  {inWorkshop ? <p className="text-[13.5px] text-(--muted)">{t('customerApp.articles.orderHint')}</p> : null}
                </div>
              </div>
            ) : null}
            <PrimaryButton onClick={() => go(`new?${a.service && single ? `service=${a.service.id}&` : ''}art=${a.id}`)}>
              {t('customerApp.news.order')}
            </PrimaryButton>
          </div>
        ) : null}
        {next ? (
          <div className="space-y-2.5">
            <p className="flex items-center gap-2 text-[16px] font-bold">
              <BookOpen className="size-4" aria-hidden />
              {t('customerApp.articles.more')}
            </p>
            <button
              type="button"
              className="ca-press flex w-full items-center gap-3.5 rounded-[18px] bg-(--card) p-3.5 text-left shadow-(--shadow)"
              onClick={() => open(next.id)}
            >
              <ArticleCover article={next} className="h-[60px] w-[82px] shrink-0 rounded-xl" />
              <span className="line-clamp-2 min-w-0 text-[15px] font-bold leading-snug">{next.title}</span>
            </button>
          </div>
        ) : null}
      </article>
    </div>
  );
}
