import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CalendarCheck, ChevronRight, MessageCircle, Navigation, PackageCheck, Phone, Star, type LucideIcon } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { SOCIAL_BRAND, SOCIAL_ICON } from '@/components/common/social-icons';
import type { SocialKind } from '@/modules/auth/schemas/contact-links-form';
import { buildMapLink, configureLeafletIcons } from '@/lib/map-utils';
import { formatPhoneDisplay } from '@/lib/phone';
import { formatNumber } from '@/lib/number-format';
import { logoKindFromSize } from '@/modules/customer-app';
import { customerAppApi, type CustomerAppCatalogService } from '@/modules/customer-app';
import { Retry, haptic, useApp, useBackButton } from './shared';
import { cn } from '@/lib/utils';
import {
  Card,
  Chip,
  Divider,
  GRADIENTS,
  Hero,
  Reveal,
  ScreenSkeleton,
  Segmented,
  EmptyCard,
} from './ui';
import { ServiceArt } from './art';
import { groupPrice, groupServices, variantLabel, type ServiceGroup } from './service-groups';
import { VariantSheet } from './variant-sheet';
import { CalculatorCard } from './home';
import { HowWeWork, WorksFeature } from './works';
import { KabinetArt } from './kabinet-art';
import { useWriteAction } from './contact-sheet';
import { overviewKey } from './orders';
import { serviceKind, type ServiceKind } from '@/components/illustrations/service-kind';

configureLeafletIcons(L);

export const catalogKey = (locale: string) => ['customer-app', 'catalog', locale];

export function useCatalog() {
  const { locale } = useApp();
  return useQuery({
    queryKey: catalogKey(locale),
    queryFn: () => customerAppApi.catalog(locale),
    staleTime: 5 * 60_000,
  });
}

/**
 * Narxlar — botdagi «💰 Narxlar» bilan bir manbadan. Ikkala bajarish turi
 * bo'lsa almashtirgich: joyida yuvishning narxi boshqacha bo'lishi mumkin.
 */
export function PricesTab() {
  const { t, webApp, locale, go } = useApp();
  const { data, isError, refetch } = useCatalog();
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  // Ochiq so'rov bor yoki qabul yopiq — karta bosilmaydi («Ishlarimiz» bilan bir qoida).
  const canOrder = Boolean(overview?.ordering && !overview.request);
  const [mode, setMode] = useState<'workshop' | 'onSite'>('workshop');
  const [variants, setVariants] = useState<ServiceGroup | null>(null);
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const both = data.workshop.length > 0 && data.onSite.length > 0;
  const listMode = both ? mode : data.workshop.length ? 'workshop' : 'onSite';
  const order = (id: string) => {
    haptic(webApp, 'tap');
    go(`new?service=${id}&mode=${listMode === 'onSite' ? 'on_site' : 'workshop'}&from=prices`);
  };
  const list = both ? data[mode] : data.workshop.length ? data.workshop : data.onSite;

  return (
    <div className="pb-32">
      {/* Korxona nomi — tepadagi qotirilgan qatorda (`TopBar`). */}
      <Hero className="pb-16 pt-2">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.tabs.prices')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-5">
        {both ? (
          <Reveal>
            <Segmented
              value={mode}
              onChange={(v) => {
                haptic(webApp, 'select');
                setMode(v);
              }}
              options={[
                { value: 'workshop', label: t('customerApp.prices.workshop') },
                { value: 'onSite', label: t('customerApp.prices.onSite') },
              ]}
            />
          </Reveal>
        ) : null}
        {list.length === 0 ? (
          <EmptyCard scene="servicesEmpty" title={t('customerApp.prices.empty')} text={t('customerApp.blank.pricesText')} />
        ) : (
          <div className="grid grid-cols-2 gap-3.5" key={mode}>
            {groupServices(list).map((g, i) => (
              <Reveal key={g.key} delay={i * 50}>
                {g.services.length > 1 ? (
                  <GroupTile
                    group={g}
                    onOpen={() => {
                      haptic(webApp, 'tap');
                      setVariants(g);
                    }}
                  />
                ) : (
                  <ServiceTile service={g.services[0]} onOrder={canOrder ? () => order(g.services[0].id) : undefined} />
                )}
              </Reveal>
            ))}
          </div>
        )}
        {variants ? (
          <VariantSheet group={variants} onPick={canOrder ? order : undefined} onClose={() => setVariants(null)} />
        ) : null}
        <CalculatorCard services={list} canOrder={false} />
        {/* Bosh sahifadan ko'chdi (2026-12-01): korxona ishlari va ish tartibi —
            xizmatni tanlayotgan mijozga kerak, bosh sahifani esa «tarqoq» qilardi. */}
        {data.portfolio.length ? (
          <Reveal delay={120}>
            <WorksFeature works={data.portfolio} />
          </Reveal>
        ) : null}
        {data.workshop.length ? (
          <Reveal delay={140}>
            <HowWeWork />
          </Reveal>
        ) : null}
      </div>
    </div>
  );
}

/** Bir nechta turi bor buyum — bosilsa turlari narxi bilan ochiladi. */
function GroupTile({ group, onOpen }: { group: ServiceGroup; onOpen: () => void }) {
  const { t } = useApp();
  const low = groupPrice(group);
  const [amount, unit] = low ? splitPrice(low.price) : [null, null];
  return (
    <Card className="flex h-full flex-col items-start p-4" onClick={onOpen}>
      <KabinetArt
        name={`item-${itemKind(group.services[0])}`}
        className="size-[72px]"
        fallback={<ServiceArt name={group.name} kind={group.kind} size={52} />}
      />
      <p className="mt-3 text-[15.5px] font-bold leading-snug">{group.name}</p>
      <p className="mt-1 line-clamp-3 text-[12.5px] leading-snug text-(--muted)">
        {group.services.map(variantLabel).join(' · ')}
      </p>
      <div className="mt-auto pt-2">
        {amount ? (
          <p className="leading-tight">
            {low!.from ? (
              <span className="block text-[12.5px] font-medium text-(--muted)">{t('customerApp.prices.from')}</span>
            ) : null}
            <span className="text-[19px] font-extrabold tabular-nums">{amount}</span>{' '}
            <span className="text-[12.5px] font-medium text-(--muted)">{unit}</span>
          </p>
        ) : null}
        <p className="mt-2 text-[13.5px] font-bold text-(--accent)">
          {t('customerApp.prices.variants', { count: group.services.length })}
        </p>
      </div>
    </Card>
  );
}

/** Bosilsa — forma shu xizmat tanlangan holda ochiladi. */
function ServiceTile({ service, onOrder }: { service: CustomerAppCatalogService; onOrder?: () => void }) {
  const { t } = useApp();
  const [amount, unit] = service.price ? splitPrice(service.price) : [null, null];
  return (
    <Card className="flex h-full flex-col items-start p-4" onClick={onOrder}>
      <KabinetArt
        name={`item-${itemKind(service)}`}
        className="size-[72px]"
        fallback={<ServiceArt name={service.name} kind={service.kind} size={52} />}
      />
      <p className="mt-3 text-[15.5px] font-bold leading-snug">{service.name}</p>
      {/* Rahbar «Xizmatlar» da yozgan tavsif — nima kiradi. */}
      {service.description ? (
        <p className="mt-1 line-clamp-4 text-[12.5px] leading-snug text-(--muted)">
          {service.description}
        </p>
      ) : null}
      <div className="mt-auto pt-2">
        {amount ? (
          <p className="leading-tight">
            <span className="text-[19px] font-extrabold tabular-nums">{amount}</span>{' '}
            <span className="text-[12.5px] font-medium text-(--muted)">{unit}</span>
          </p>
        ) : (
          <Chip>{t('customerApp.prices.byAgreement')}</Chip>
        )}
        {/* Tezkor — tezroq tayyor bo'ladi, narxi alohida (faqat sexda). */}
        {amount && service.expressPrice ? (
          <p className="mt-0.5 text-[12.5px] font-medium text-(--muted)">
            {t('customerApp.prices.express', { price: service.expressPrice })}
          </p>
        ) : null}
        {onOrder ? (
          <p className="mt-2 text-[13.5px] font-bold text-(--accent)">{t('customerApp.newOrder.cta')}</p>
        ) : null}
      </div>
    </Card>
  );
}

/** Xizmatning O'Z turi ustun; nomdan taxmin — eski server uchun (`ServiceArt` kabi). */
function itemKind(s: CustomerAppCatalogService): ServiceKind {
  const own = s.kind;
  return own === 'carpet' || own === 'quilt' || own === 'curtain' || own === 'sofa' || own === 'other'
    ? own
    : serviceKind(s.name);
}

/** «11 000 so‘m/m²» → ["11 000", "so‘m/m²"] — raqam katta, birlik kichik. */
function splitPrice(price: string): [string, string] {
  const m = price.match(/^([\d\s.,]+)\s*(.*)$/);
  return m ? [m[1].trim(), m[2]] : [price, ''];
}

/**
 * Aloqa — HAMMASI ko'rinib turadi: har raqam (bosilsa qo'ng'iroq), har
 * tarmoq o'z `@nomi` bilan, manzil xarita va yo'nalish bilan, ish vaqti.
 * Faqat tarmoq nomini (`Telegram`) ko'rsatish yetmasdi — mijoz qaysi
 * akkauntga yozayotganini bilmasdi.
 */
/**
 * «Biz haqimizda» — korxonaning ilovadagi sahifasi (Profil → Korxona). Ilgari
 * «Aloqa» edi: sarlavhada korxona nomi va BOT TAVSIFI («Demo bot») turardi —
 * u BotFather oynasi uchun yozilgan, mijozga korxona haqida hech narsa demaydi
 * (egasi, 2026-12-02). Endi tartib mijoz savoli bo'yicha: kim bu (logotip,
 * shior, rahbar yozgan matn, bazadagi raqamlar) → hozir bog'lana olamanmi
 * (holat + 2 tugma) → ishlari → qayerda va qachon → boshqa yo'llar.
 * «Yo'l ko'rsatish» manzil yonida, qo'ng'iroq bitta joyda (eski sahifada
 * katta tugma va yashil doira — ikki marta edi).
 */
export function AboutScreen() {
  const { t, webApp, go, locale } = useApp();
  // «Men» ichidan ochiladi — Telegram «Orqaga» tugmasi u yerga qaytaradi.
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useCatalog();
  // Brauzerda «Yozish» — AI suhbati; ilgari `close()` edi va hech narsa qilmasdi.
  const write = useWriteAction();
  // Mijozlar bahosi — bosh sahifadagi bilan bir manba (kichik namunada `null`).
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    staleTime: 60_000,
  });
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const c = data.contact;
  const about = c.about ?? null;
  const openLink = (url: string) => {
    haptic(webApp, 'tap');
    if (webApp.openLink) webApp.openLink(url);
    else window.open(url, '_blank');
  };
  const mapUrl = c.location ? buildMapLink(c.location.lat, c.location.lng) : null;
  // Telegram havolasi ilova ICHIDA ochilsin (chat), tashqi brauzerda emas.
  const openSocial = (kind: SocialKind, url: string) => {
    haptic(webApp, 'tap');
    if (kind === 'telegram' && webApp.openTelegramLink) webApp.openTelegramLink(url);
    else if (webApp.openLink) webApp.openLink(url);
    else window.open(url, '_blank');
  };
  const phones = [c.phone, ...c.phones].filter((p): p is string => Boolean(p));
  const hv = c.hoursView ?? null;
  const status =
    c.openNow === null
      ? null
      : c.openNow
        ? hv
          ? t('customerApp.contact.openUntil', { time: hv.close })
          : t('customerApp.contact.openNow')
        : t('customerApp.contact.closedNow');
  // Ikki gap — server matnida nuqta bo'lmasa, «dam olish kuni Operator…» qo'shilib ketardi.
  const closedNote =
    c.openNow === false
      ? [c.closedReason, c.nextCall]
          .filter((x): x is string => Boolean(x))
          .map((x) => (/[.!?]$/.test(x.trim()) ? x.trim() : `${x.trim()}.`))
          .join(' ')
      : '';
  // Raqamlar ikonka bilan bir qatorda: ilgari bitta «140+» katta kulrang
  // qutida yolg'iz turardi (owner 2026-12-07: «chiroyli qilish kerak»).
  const ratings = overview?.ratings ?? null;
  const facts = [
    about?.foundedYear
      ? // Yil + «dan beri» — son bilan «N yil» ko'plik shakllarisiz, har tilda to'g'ri.
        { icon: CalendarCheck, value: String(about.foundedYear), label: t('customerApp.about.since') }
      : null,
    about?.ordersDone
      ? { icon: PackageCheck, value: `${formatNumber(about.ordersDone)}+`, label: t('customerApp.about.ordersDone') }
      : null,
    ratings
      ? { icon: Star, value: ratings.avg.toFixed(1).replace('.', ','), label: t('customerApp.about.rating') }
      : null,
  ].filter((f): f is { icon: LucideIcon; value: string; label: string } => Boolean(f));
  // Nima qilamiz — katalogdagi xizmat nomlari (takrorsiz); tafsil va narx — «Narxlar».
  const serviceNames = [...new Set([...data.workshop, ...data.onSite].map((x) => x.name))];
  const works = data.portfolio.slice(0, 3);
  const empty = !phones.length && !c.socials.length && !c.address && !c.location && !c.hours && !about?.text;
  if (empty) {
    return (
      <div className="pb-16">
        <Hero className="pb-16">
          <h1 className="text-[24px] font-extrabold tracking-tight">{c.name}</h1>
        </Hero>
        <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
          <EmptyCard scene="empty" title={t('customerApp.contact.empty')} text={t('customerApp.blank.contactText')} />
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24">
      <Hero className="pb-20">
        <AboutHead name={c.name} src={mediaUrl(about?.logoUrl ?? null)} kind={about?.logo ?? 'auto'} tagline={about?.tagline ?? null} />
      </Hero>

      <div className="relative z-10 mx-auto -mt-14 max-w-lg space-y-4 px-4">
        <Reveal>
          <Card className="p-4">
            {status ? (
              <p className="flex items-center gap-2.5 text-[15.5px] font-extrabold">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: c.openNow ? 'var(--success)' : 'var(--danger)' }}
                />
                {status}
              </p>
            ) : null}
            {closedNote ? <p className="mt-1 text-[13px] leading-snug text-(--muted)">{closedNote}</p> : null}
            <div className={cn('grid gap-2', write ? 'grid-cols-2' : 'grid-cols-1', status || closedNote ? 'mt-3.5' : '')}>
              <ActionButton
                icon={Phone}
                label={t('customerApp.quick.call')}
                href={phones[0] ? `tel:${phones[0]}` : undefined}
                onTap={() => haptic(webApp, 'tap')}
                primary
              />
              {write ? <ActionButton icon={MessageCircle} label={t('customerApp.about.write')} onClick={write.run} /> : null}
            </div>
          </Card>
        </Reveal>

        {about?.text || facts.length ? (
          <Reveal delay={60}>
            <Card className="p-5">
              <h2 className="text-[17px] font-extrabold tracking-tight">{t('customerApp.about.title')}</h2>
              {about?.text ? (
                <p className="mt-2 whitespace-pre-line text-[14.5px] leading-relaxed text-(--text)">{about.text}</p>
              ) : null}
              {facts.length ? (
                <div
                  className={cn('grid gap-2', about?.text ? 'mt-4' : 'mt-3')}
                  style={{ gridTemplateColumns: `repeat(${facts.length}, minmax(0, 1fr))` }}
                >
                  {facts.map((f) => (
                    <div
                      key={f.label}
                      className={cn(
                        'rounded-[14px] bg-(--card-2) px-3 py-3',
                        facts.length === 1 ? 'flex items-center gap-3' : 'text-center',
                      )}
                    >
                      <f.icon
                        className={cn('size-5 shrink-0', facts.length === 1 ? '' : 'mx-auto mb-1.5')}
                        style={{ color: 'var(--accent)' }}
                        strokeWidth={2.2}
                      />
                      <div className="min-w-0">
                        <p className="text-[19px] font-extrabold tabular-nums leading-tight tracking-tight">{f.value}</p>
                        <p className="mt-0.5 text-[12px] leading-snug text-(--muted)">{f.label}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          </Reveal>
        ) : null}

        {serviceNames.length ? (
          <Reveal delay={75}>
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-extrabold tracking-tight">{t('customerApp.about.services')}</h2>
                <button
                  type="button"
                  onClick={() => {
                    haptic(webApp, 'tap');
                    go('prices');
                  }}
                  className="ca-press flex items-center gap-0.5 text-[13px] font-bold text-(--accent)"
                >
                  {t('customerApp.tabs.prices')}
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {serviceNames.map((n) => (
                  <span key={n} className="rounded-full bg-(--card-2) px-3 py-1.5 text-[13.5px] font-semibold">
                    {n}
                  </span>
                ))}
              </div>
            </Card>
          </Reveal>
        ) : null}

        {works.length ? (
          <Reveal delay={90}>
            <Card className="p-4" onClick={() => go('works')}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15.5px] font-extrabold">{t('customerApp.works.title')}</span>
                <span className="flex items-center gap-0.5 text-[13px] font-bold text-(--accent)">
                  {t('customerApp.works.count', { count: data.portfolio.length })}
                  <ChevronRight className="size-4" />
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {works.map((w) => (
                  <img
                    key={w.id}
                    src={mediaUrl(w.after) ?? undefined}
                    alt={w.title ?? ''}
                    loading="lazy"
                    className="aspect-square w-full rounded-[12px] bg-(--card-2) object-cover"
                  />
                ))}
              </div>
            </Card>
          </Reveal>
        ) : null}

        {c.location || c.address || hv || c.hours ? (
          <Reveal delay={120}>
            <Card className="overflow-hidden p-0">
              {c.location ? <StaticMap lat={c.location.lat} lng={c.location.lng} /> : null}
              {!c.address && mapUrl ? (
                // Manzil matni yo'q — «Manzil: Xaritada belgilangan» bo'sh gap edi; faqat tugma.
                <div className="px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => openLink(mapUrl)}
                    className="ca-press flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-[14.5px] font-bold"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Navigation className="size-4" />
                    {t('customerApp.contact.routeShort')}
                  </button>
                </div>
              ) : c.address ? (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-(--muted)">{t('customerApp.contact.addressHeader')}</span>
                    <span className="mt-0.5 block text-[15px] font-bold leading-snug">{c.address}</span>
                  </span>
                  {mapUrl ? (
                    <button
                      type="button"
                      onClick={() => openLink(mapUrl)}
                      className="ca-press flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <Navigation className="size-4" />
                      {t('customerApp.contact.routeShort')}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {hv || c.hours ? (
                <div className={cn('px-4 pb-4', c.address || mapUrl ? 'border-t border-(--line) pt-3.5' : 'pt-4')}>
                  <p className="text-[12.5px] text-(--muted)">{t('customerApp.contact.hours')}</p>
                  {hv ? (
                    <>
                      <div className="mt-1 flex items-baseline justify-between gap-3 text-[14.5px]">
                        <span>{hv.days}</span>
                        <span className="shrink-0 font-bold tabular-nums">{hv.time}</span>
                      </div>
                      {hv.off ? (
                        <div className="mt-1.5 flex items-baseline justify-between gap-3 text-[14.5px] text-(--muted)">
                          <span>{hv.off}</span>
                          <span className="shrink-0">{t('customerApp.contact.dayOff')}</span>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p className="mt-1 text-[14.5px] font-semibold">{c.hours}</p>
                  )}
                </div>
              ) : null}
            </Card>
          </Reveal>
        ) : null}

        {/* Boshqa yo'llar: asosiy raqam yuqoridagi tugmada — bu yerda faqat qo'shimchalari. */}
        {phones.length > 1 || c.socials.length ? (
          <Reveal delay={150}>
            <Card className="px-4 py-1">
              {phones.slice(1).map((p, i) => (
                <div key={p}>
                  {i > 0 ? <Divider /> : null}
                  <a href={`tel:${p}`} onClick={() => haptic(webApp, 'tap')} className="ca-press flex items-center gap-3 py-3">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-[10px]"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      aria-hidden
                    >
                      <Phone className="size-[17px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold tabular-nums">{formatPhoneDisplay(p)}</span>
                      <span className="block text-[12.5px] text-(--muted)">{t('customerApp.contact.extraPhone')}</span>
                    </span>
                    <ChevronRight className="size-4 text-(--muted)" />
                  </a>
                </div>
              ))}
              {c.socials.map((link, i) => {
                const Icon = SOCIAL_ICON[link.kind];
                return (
                  <div key={link.kind}>
                    {i > 0 || phones.length > 1 ? <Divider /> : null}
                    <button
                      type="button"
                      onClick={() => openSocial(link.kind, link.url)}
                      className="ca-press flex w-full items-center gap-3 py-3 text-left"
                    >
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] text-white"
                        style={{ background: socialGradient(link.kind) }}
                      >
                        <Icon className="size-[17px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold">{SOCIAL_BRAND[link.kind] ?? t('customerApp.contact.website')}</span>
                        <span className="block truncate text-[12.5px] text-(--muted)">{link.display}</span>
                      </span>
                      <ChevronRight className="size-4 text-(--muted)" />
                    </button>
                  </div>
                );
              })}
            </Card>
          </Reveal>
        ) : null}

        {/* Siyosat — sahifa oxirida kichik havola (boshqa ilovalarda ham «haqida» /
            «huquqiy» ichida, asosiy menyuda emas). Mehmonga ham ochiq. */}
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => go('privacy')}
            className="ca-press px-3 py-2 text-[13px] font-semibold text-(--muted) underline-offset-4 hover:underline"
          >
            {t('customerApp.consent.policyShort')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Sarlavha: logotip OQ plastinkada (`BrandLogo` qoidasi). Belgi (`mark`) —
 * yonida nom; nomli logotip (`wordmark`) — nom qayta yozilmaydi, faqat
 * ekran o'quvchi uchun. Logotip yo'q yoki yuklanmasa — bosh harf + nom.
 */
function AboutHead({
  name,
  src,
  kind,
  tagline,
}: {
  name: string;
  src: string | null;
  kind: 'auto' | 'mark' | 'wordmark';
  tagline: string | null;
}) {
  const [broken, setBroken] = useState(false);
  const [auto, setAuto] = useState<'mark' | 'wordmark'>('mark');
  const shape = !src || broken ? 'none' : kind === 'auto' ? auto : kind;
  const taglineEl = tagline ? <p className="mt-1 line-clamp-2 text-[13.5px] text-white/80">{tagline}</p> : null;
  const img = src && !broken ? (
    <img
      src={src}
      alt={shape === 'wordmark' ? name : ''}
      onLoad={(e) => setAuto(logoKindFromSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight))}
      onError={() => setBroken(true)}
      className={shape === 'wordmark' ? 'block h-11 max-w-[220px] object-contain' : 'block size-[52px] object-contain'}
    />
  ) : null;
  if (shape === 'wordmark') {
    return (
      <div>
        <span className="inline-flex h-16 items-center rounded-[20px] bg-white px-4 shadow-sm">{img}</span>
        <h1 className="sr-only">{name}</h1>
        {taglineEl}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3.5">
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-white shadow-sm">
        {img ?? (
          <span className="text-[26px] font-extrabold" style={{ color: 'var(--brand)' }}>
            {name.trim().charAt(0).toUpperCase()}
          </span>
        )}
      </span>
      <div className="min-w-0">
        <h1 className="line-clamp-2 text-[22px] font-extrabold leading-tight tracking-tight">{name}</h1>
        {taglineEl}
      </div>
    </div>
  );
}

/** Bog'lanish tugmasi; ishlamaydigani (raqam yo'q) — o'chiq ko'rinadi. */
function ActionButton({
  icon: Icon,
  label,
  href,
  onClick,
  onTap,
  primary,
}: {
  icon: typeof Phone;
  label: string;
  href?: string;
  onClick?: () => void;
  onTap?: () => void;
  primary?: boolean;
}) {
  const cls =
    'ca-press flex items-center justify-center gap-2 rounded-[14px] py-3.5 text-[14.5px] font-bold disabled:opacity-40';
  const style = primary ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--accent-soft)', color: 'var(--accent)' };
  const inner = (
    <>
      <Icon className="size-[19px]" />
      {label}
    </>
  );
  if (href) {
    return (
      <a href={href} onClick={onTap} className={cls} style={style}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" disabled={!onClick} onClick={onClick} className={cls} style={style}>
      {inner}
    </button>
  );
}

function socialGradient(kind: SocialKind): string {
  return kind === 'website' ? GRADIENTS.teal : GRADIENTS[kind];
}

/** Sex nuqtasi — faqat ko'rish uchun (surish va kattalashtirish o'chiq). */
function StaticMap({ lat, lng }: { lat: number; lng: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    try {
      const map = L.map(ref.current, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        touchZoom: false,
        attributionControl: false,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
      L.marker([lat, lng]).addTo(map);
      return () => {
        map.remove();
      };
    } catch {
      setFailed(true);
    }
  }, [lat, lng]);
  if (failed) return null;
  return <div ref={ref} className="h-40 bg-(--card-2)" />;
}
