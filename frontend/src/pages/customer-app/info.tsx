import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MessageCircle, Navigation, Phone } from 'lucide-react';
import { SOCIAL_BRAND, SOCIAL_ICON } from '@/components/common/social-icons';
import type { SocialKind } from '@/modules/auth/schemas/contact-links-form';
import { buildMapLink, configureLeafletIcons } from '@/lib/map-utils';
import { formatPhoneDisplay } from '@/lib/phone';
import { customerAppApi, type CustomerAppCatalogService } from '@/modules/customer-app';
import { Retry, backToChat, haptic, useApp, useBackButton } from './shared';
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
import { CalculatorCard } from './home';
import { HowWeWork, WorksFeature } from './works';
import { KabinetArt } from './kabinet-art';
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
  const { t, webApp } = useApp();
  const { data, isError, refetch } = useCatalog();
  const [mode, setMode] = useState<'workshop' | 'onSite'>('workshop');
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const both = data.workshop.length > 0 && data.onSite.length > 0;
  const list = both ? data[mode] : data.workshop.length ? data.workshop : data.onSite;

  return (
    <div className="pb-32">
      <Hero className="pb-16">
        <p className="text-[13px] font-medium text-white/75">{data.contact.name}</p>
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
            {list.map((s, i) => (
              <Reveal key={s.id} delay={i * 50}>
                <ServiceTile service={s} />
              </Reveal>
            ))}
          </div>
        )}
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

function ServiceTile({ service }: { service: CustomerAppCatalogService }) {
  const { t } = useApp();
  const [amount, unit] = service.price ? splitPrice(service.price) : [null, null];
  return (
    <Card className="flex h-full flex-col p-4">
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
export function ContactTab() {
  const { t, webApp, go } = useApp();
  // «Men» ichidan ochiladi — Telegram «Orqaga» tugmasi u yerga qaytaradi.
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useCatalog();
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const c = data.contact;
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
  const empty = !phones.length && !c.socials.length && !c.address && !c.location && !c.hours;
  if (empty) {
    return (
      <div className="pb-16">
        <Hero className="pb-16">
          <h1 className="text-[26px] font-extrabold tracking-tight">{c.name}</h1>
        </Hero>
        <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
          <EmptyCard scene="empty" title={t('customerApp.contact.empty')} text={t('customerApp.blank.contactText')} />
        </div>
      </div>
    );
  }
  const status =
    c.openNow === null
      ? null
      : c.openNow
        ? hv
          ? t('customerApp.contact.openUntil', { time: hv.close })
          : t('customerApp.contact.openNow')
        : t('customerApp.contact.closedNow');
  const closedNote = c.openNow === false ? [c.closedReason, c.nextCall].filter(Boolean).join(' ') : '';

  // Tartib — mijozning savoli bo'yicha: ochiqmi va bitta bosishda bog'lanish
  // (qo'ng'iroq, chat, yo'l), keyin manzil xaritada, ish vaqti, raqamlar, tarmoqlar.
  return (
    <div className="pb-24">
      <Hero className="pb-20">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-tight">{c.name}</h1>
        {c.description ? <p className="mt-1 line-clamp-2 text-[14px] text-white/85">{c.description}</p> : null}
      </Hero>

      <div className="relative z-10 mx-auto -mt-14 max-w-lg space-y-4 px-4">
        <Reveal>
          <Card className="p-4">
            {status ? (
              <p className="flex items-center gap-2.5 text-[16px] font-extrabold">
                <span
                  className="size-2.5 rounded-full"
                  style={{
                    background: c.openNow ? 'var(--success)' : 'var(--danger)',
                    boxShadow: `0 0 0 4px ${c.openNow ? 'var(--success-soft)' : 'var(--danger-soft, rgba(244,63,94,.15))'}`,
                  }}
                />
                {status}
              </p>
            ) : null}
            {closedNote ? <p className="mt-1.5 text-[13px] leading-snug text-(--muted)">{closedNote}</p> : null}
            <div className={cn('grid gap-2', status ? 'mt-3.5' : '', 'grid-cols-3')}>
              <ContactAction
                icon={Phone}
                label={t('customerApp.quick.call')}
                href={phones[0] ? `tel:${phones[0]}` : undefined}
                primary
              />
              <ContactAction icon={MessageCircle} label={t('customerApp.contact.chat')} onClick={() => backToChat(webApp)} />
              <ContactAction
                icon={Navigation}
                label={t('customerApp.contact.routeShort')}
                onClick={mapUrl ? () => openLink(mapUrl) : undefined}
              />
            </div>
          </Card>
        </Reveal>

        {c.location || c.address ? (
          <Reveal delay={60}>
            <Card className="overflow-hidden p-0">
              {c.location ? <StaticMap lat={c.location.lat} lng={c.location.lng} /> : null}
              {c.address ? (
                <div className="px-4 py-3.5">
                  <p className="text-[11.5px] font-bold uppercase tracking-wider text-(--muted)">{t('customerApp.contact.addressHeader')}</p>
                  <p className="mt-1 text-[15.5px] font-bold leading-snug">{c.address}</p>
                </div>
              ) : null}
            </Card>
          </Reveal>
        ) : null}

        {hv || c.hours ? (
          <Reveal delay={90}>
            <Card className="p-4">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-(--muted)">{t('customerApp.contact.hours')}</p>
              {hv ? (
                <>
                  <div className="mt-2 flex items-baseline justify-between gap-3 text-[14.5px]">
                    <span>{hv.days}</span>
                    <span className="shrink-0 font-bold tabular-nums">{hv.time}</span>
                  </div>
                  {hv.off ? (
                    <div className="mt-2 flex items-baseline justify-between gap-3 text-[14.5px] text-(--muted)">
                      <span>{hv.off}</span>
                      <span className="shrink-0">{t('customerApp.contact.dayOff')}</span>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="mt-2 text-[14.5px] font-semibold">{c.hours}</p>
              )}
              <p className="mt-3 text-[12.5px] leading-snug text-(--muted)">{t('customerApp.contact.anyTime')}</p>
            </Card>
          </Reveal>
        ) : null}

        {phones.length ? (
          <Reveal delay={120}>
            <Card className="px-4 py-1.5">
              <p className="pt-2.5 text-[11.5px] font-bold uppercase tracking-wider text-(--muted)">{t('customerApp.contact.phones')}</p>
              {phones.map((p, i) => (
                <div key={p}>
                  {i > 0 ? <Divider /> : null}
                  <a href={`tel:${p}`} onClick={() => haptic(webApp, 'tap')} className="ca-press flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16.5px] font-bold tabular-nums">{formatPhoneDisplay(p)}</span>
                      <span className="block text-[12.5px] text-(--muted)">
                        {i === 0 ? t('customerApp.contact.mainPhone') : t('customerApp.contact.extraPhone')}
                      </span>
                    </span>
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-full"
                      style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
                      aria-hidden
                    >
                      <Phone className="size-[18px]" />
                    </span>
                  </a>
                </div>
              ))}
            </Card>
          </Reveal>
        ) : null}

        {c.socials.length ? (
          <Reveal delay={150}>
            <Card className="p-4">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-(--muted)">{t('customerApp.contact.socials')}</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {c.socials.map((link) => {
                  const Icon = SOCIAL_ICON[link.kind];
                  return (
                    <button
                      key={link.kind}
                      type="button"
                      onClick={() => openSocial(link.kind, link.url)}
                      className="ca-press flex min-w-0 items-center gap-2.5 rounded-[14px] bg-(--card-2) p-2.5 text-left"
                    >
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] text-white"
                        style={{ background: socialGradient(link.kind) }}
                      >
                        <Icon className="size-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-bold">{SOCIAL_BRAND[link.kind] ?? t('customerApp.contact.website')}</span>
                        <span className="block truncate text-[12px] text-(--muted)">{link.display}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </Reveal>
        ) : null}
      </div>
    </div>
  );
}

/** Aloqa sahifasining katta amal tugmasi; ishlamaydigani (raqam/nuqta yo'q) — chizilmaydi emas, o'chiq. */
function ContactAction({
  icon: Icon,
  label,
  href,
  onClick,
  primary,
}: {
  icon: typeof Phone;
  label: string;
  href?: string;
  onClick?: () => void;
  primary?: boolean;
}) {
  const cls = 'ca-press flex flex-col items-center justify-center gap-1.5 rounded-[14px] py-3 text-[12.5px] font-bold disabled:opacity-40';
  const style = primary ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--accent-soft)', color: 'var(--accent)' };
  const inner = (
    <>
      <Icon className="size-[21px]" />
      <span className="px-1 text-center leading-tight">{label}</span>
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls} style={style}>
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
  return <div ref={ref} className="h-52 bg-(--card-2)" />;
}
