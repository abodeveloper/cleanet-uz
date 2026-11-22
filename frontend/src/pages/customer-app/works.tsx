import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronsLeftRight } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppWork } from '@/modules/customer-app';
import { overviewKey } from './orders';
import { useCatalog } from './info';
import { Retry, haptic, useApp, useBackButton } from './shared';
import { StageScene } from './art';
import { Card, Chip, Hero, PrimaryButton, Reveal, ScreenSkeleton } from './ui';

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
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const canOrder = Boolean(overview?.ordering && !overview.request);
  return <WorksList works={data.portfolio} canOrder={canOrder} name={data.contact.name} />;
}

/** Ro'yxat — xizmat bo'yicha filtr (2 va undan ortiq xizmat bo'lsa). */
function WorksList({ works: all, canOrder, name }: { works: CustomerAppWork[]; canOrder: boolean; name: string }) {
  const { t, webApp } = useApp();
  const [filter, setFilter] = useState<string | null>(null);
  const services = [...new Map(all.filter((w) => w.service).map((w) => [w.service!.id, w.service!.name])).entries()];
  const works = filter ? all.filter((w) => w.service?.id === filter) : all;

  return (
    <div className="pb-16">
      <Hero className="pb-16 pt-8">
        <p className="text-[13px] font-medium text-white/75">{name}</p>
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.works.title')}</h1>
        <p className="mt-1 text-[14px] leading-snug text-white/85">
          {all.length ? t('customerApp.works.lead') : t('customerApp.works.howTitle')}
        </p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-5">
        {services.length > 1 ? (
          <div className="ca-scroll -mx-5 flex gap-2 overflow-x-auto px-5">
            {[[null, `${t('customerApp.works.all')} · ${all.length}`] as const, ...services].map(([id, label]) => {
              const on = filter === id;
              return (
                <button
                  key={id ?? 'all'}
                  type="button"
                  onClick={() => {
                    haptic(webApp, 'select');
                    setFilter(id);
                  }}
                  className="ca-press shrink-0 rounded-full px-3.5 py-2 text-[13.5px] font-semibold shadow-(--shadow)"
                  style={on ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card)' }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ) : null}
        {all.length === 0 ? (
          <HowWeWork bare />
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
      {work.title || work.description || service ? (
        <div className="space-y-3 p-4">
          {work.title || work.description ? (
            <div>
              {work.title ? <p className="text-[16.5px] font-extrabold leading-snug">{work.title}</p> : null}
              {work.description ? (
                <p className="mt-1 text-[14px] leading-relaxed text-(--muted)">{work.description}</p>
              ) : null}
            </div>
          ) : null}
          {service ? (
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="brand">{service.name}</Chip>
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
      className={cn('relative aspect-[4/3] w-full select-none overflow-hidden bg-(--card-2)', className)}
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
      <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide text-white">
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
        className="pointer-events-none absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-(--accent) shadow-[0_6px_20px_rgba(0,0,0,.3)]"
        style={{ left: `${pos}%` }}
      >
        <ChevronsLeftRight className="size-5" />
      </span>
      {hint && !touched ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span className="rounded-full bg-black/60 px-3 py-1.5 text-[12.5px] font-semibold text-white">
            {t('customerApp.works.drag')}
          </span>
        </span>
      ) : null}
    </div>
  );
}

/**
 * Bosh sahifadagi «Ishlarimiz» — bitta katta solishtirgich, nomi, tavsifi
 * va xizmati bilan; ostida «Barcha ishlar». Oddiy rasm lentasi «sayoz»
 * deb rad etilgan (2026-11-22).
 */
export function WorksFeature({ works }: { works: CustomerAppWork[] }) {
  const { t, go } = useApp();
  const w = works[0];
  return (
    <section>
      <div className="px-1 pb-3">
        <h2 className="text-[20px] font-extrabold tracking-tight">{t('customerApp.works.title')}</h2>
        <p className="mt-0.5 text-[13.5px] text-(--muted)">{t('customerApp.works.lead')}</p>
      </div>
      <WorkCard work={w} canOrder={false} hint />
      {works.length > 1 ? (
        <button
          type="button"
          onClick={() => go('works')}
          className="ca-press mt-2.5 w-full rounded-[16px] bg-(--card) py-3 text-[14px] font-bold text-(--accent) shadow-(--shadow)"
        >
          {t('customerApp.works.seeAll', { count: works.length })}
        </button>
      ) : null}
    </section>
  );
}

/**
 * Korxona o'z ishini joylamagan bo'lsa — «Biz qanday ishlaymiz»: bosqich
 * sahnalari (umumiy chizilgan rasm). Boshqa sexning «oldin / keyin»i
 * ATAYLAB ko'rsatilmaydi — mijozni aldash bo'lardi.
 */
export function HowWeWork({ bare = false }: { bare?: boolean }) {
  const { t } = useApp();
  const steps = [
    // Neytral qadamlar — olib ketish/yetkazish va yuvish usuli va'da qilinmaydi.
    { status: 'pending', key: 'customerApp.works.how.pickup' },
    { status: 'washing', key: 'customerApp.works.how.wash' },
    { status: 'packaged', key: 'customerApp.works.how.ready' },
    { status: 'completed', key: 'customerApp.works.how.back' },
  ];
  return (
    <section>
      {bare ? null : (
        <h2 className="px-1 pb-3 text-[20px] font-extrabold tracking-tight">{t('customerApp.works.howTitle')}</h2>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {steps.map((s, i) => (
          <Card key={s.key} className="p-2.5">
            <StageScene order={{ status: s.status, fulfillmentMode: 'workshop' }} />
            <p className="px-1 pb-1 text-[13.5px] font-bold">
              <span className="text-(--muted)">{i + 1}. </span>
              {t(s.key)}
            </p>
          </Card>
        ))}
      </div>
    </section>
  );
}
