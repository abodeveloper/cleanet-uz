import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronsLeftRight, Images, Sparkles } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppWork } from '@/modules/customer-app';
import { overviewKey } from './orders';
import { useCatalog } from './info';
import { CenterNote, Retry, haptic, useApp, useBackButton } from './shared';
import { Card, Chip, Hero, PrimaryButton, Reveal, ScreenSkeleton, SectionTitle } from './ui';

/**
 * Korxona ishlari — rahbar sozlamalarda joylagan «oldin / keyin»
 * juftliklari. Botdagi «🖼 Ishlarimiz» tugmasi shu ekranni ochadi; bosh
 * sahifada esa qisqa lenta. Buyurtma rasmlaridan olinmaydi.
 */
export function WorksScreen() {
  const { t, locale, go } = useApp();
  // Bot tugmasidan to'g'ridan-to'g'ri ochiladi — orqada tarix bo'lmasligi
  // mumkin, shuning uchun «Orqaga» doim bosh sahifaga.
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useCatalog();
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const works = data.portfolio;
  const canOrder = Boolean(overview?.ordering && !overview.request);

  return (
    <div className="pb-16">
      <Hero className="pb-16 pt-8">
        <p className="text-[13px] font-medium text-white/75">{data.contact.name}</p>
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.works.title')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.works.subtitle')}</p>
        {works.length ? (
          <Chip tone="glass" className="mt-3">
            <Images className="size-3.5" />
            {t('customerApp.works.count', { count: works.length })}
          </Chip>
        ) : null}
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-5">
        {works.length === 0 ? (
          <Card>
            <CenterNote>{t('customerApp.works.empty')}</CenterNote>
          </Card>
        ) : (
          works.map((w, i) => (
            <Reveal key={w.id} delay={Math.min(i, 4) * 60}>
              <WorkCard work={w} canOrder={canOrder} hint={i === 0} />
            </Reveal>
          ))
        )}
      </div>
    </div>
  );
}

function WorkCard({
  work,
  canOrder,
  hint,
}: {
  work: CustomerAppWork;
  canOrder: boolean;
  hint: boolean;
}) {
  const { t, go } = useApp();
  const service = work.service;
  return (
    <Card className="overflow-hidden p-0">
      <CompareSlider before={work.before} after={work.after} hint={hint} />
      {work.title || service ? (
        <div className="space-y-3 p-4">
          {work.title ? <p className="text-[16px] font-bold leading-snug">{work.title}</p> : null}
          {service ? (
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="brand">
                <Sparkles className="size-3.5" />
                {service.name}
              </Chip>
              {service.price ? <Chip>{service.price}</Chip> : null}
            </div>
          ) : null}
          {service && canOrder ? (
            <PrimaryButton variant="soft" onClick={() => go(`new?service=${service.id}`)}>
              {t('customerApp.works.order')}
            </PrimaryButton>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

/**
 * Oldin/keyin solishtirgich: «keyin» to'liq, «oldin» chapdan kesilgan,
 * o'rtadagi tutqich suriladi. `touch-action: pan-y` — sahifani tik
 * aylantirish ishlayveradi, faqat yon harakat surgichni oladi.
 */
export function CompareSlider({
  before,
  after,
  hint = false,
  className,
}: {
  before: string;
  after: string;
  hint?: boolean;
  className?: string;
}) {
  const { t, webApp } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(50);
  const [touched, setTouched] = useState(false);

  const moveTo = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setPos(Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100)));
  };

  return (
    <div
      ref={ref}
      className={cn('relative aspect-square w-full select-none overflow-hidden bg-(--card-2)', className)}
      style={{ touchAction: 'pan-y' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!touched) {
          setTouched(true);
          haptic(webApp, 'select');
        }
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e.clientX);
      }}
    >
      <img
        src={mediaUrl(after) ?? undefined}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-cover"
      />
      <img
        src={mediaUrl(before) ?? undefined}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-cover"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      />
      <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide text-white backdrop-blur">
        {t('customerApp.works.before')}
      </span>
      <span
        className="absolute right-3 top-3 rounded-full px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide text-white"
        style={{ background: 'var(--accent)' }}
      >
        {t('customerApp.works.after')}
      </span>
      <span
        className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-white shadow-[0_0_12px_rgba(0,0,0,.35)]"
        style={{ left: `${pos}%` }}
      />
      <span
        className="pointer-events-none absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1d4ed8] shadow-[0_6px_20px_rgba(0,0,0,.3)]"
        style={{ left: `${pos}%` }}
      >
        <ChevronsLeftRight className="size-5" />
      </span>
      {hint && !touched ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span className="rounded-full bg-black/55 px-3 py-1.5 text-[12.5px] font-semibold text-white backdrop-blur">
            {t('customerApp.works.drag')}
          </span>
        </span>
      ) : null}
    </div>
  );
}

/** Bosh sahifadagi lenta — yarmi «oldin», yarmi «keyin»; bosilsa ishlar ekrani. */
export function WorksStrip({ works }: { works: CustomerAppWork[] }) {
  const { t, go } = useApp();
  return (
    <section>
      <SectionTitle
        action={
          <button
            type="button"
            onClick={() => go('works')}
            className="text-[14px] font-semibold text-[#3b82f6]"
          >
            {t('customerApp.seeAll')}
          </button>
        }
      >
        {t('customerApp.works.title')}
      </SectionTitle>
      <div className="ca-scroll -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-3">
        {works.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => go('works')}
            className="ca-press relative aspect-[4/3] w-[72%] shrink-0 snap-center overflow-hidden rounded-[22px] bg-(--card-2) shadow-(--shadow)"
          >
            <span className="absolute inset-0 grid grid-cols-2 gap-[3px] bg-white">
              <img src={mediaUrl(w.before) ?? undefined} alt="" className="size-full object-cover" loading="lazy" />
              <img src={mediaUrl(w.after) ?? undefined} alt="" className="size-full object-cover" loading="lazy" />
            </span>
            <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
              {t('customerApp.works.before')}
            </span>
            <span
              className="absolute right-2.5 top-2.5 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase text-white"
              style={{ background: 'var(--accent)' }}
            >
              {t('customerApp.works.after')}
            </span>
            {w.title ? (
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8 text-left text-[14px] font-semibold text-white">
                {w.title}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
}
