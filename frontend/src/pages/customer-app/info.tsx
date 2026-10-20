import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowUpRight, Clock, Info, MapPin, Navigation, Phone } from 'lucide-react';
import { SOCIAL_BRAND, SOCIAL_ICON } from '@/components/common/social-icons';
import type { SocialKind } from '@/modules/auth/schemas/contact-links-form';
import { buildMapLink, configureLeafletIcons } from '@/lib/map-utils';
import { mediaUrl } from '@/lib/media-url';
import { formatPhoneDisplay } from '@/lib/phone';
import { customerAppApi, type CustomerAppCatalogService } from '@/modules/customer-app';
import { CenterNote, Retry, haptic, useApp } from './shared';
import {
  Avatar,
  Card,
  Chip,
  Divider,
  GRADIENTS,
  Hero,
  IconBadge,
  Reveal,
  PrimaryButton,
  Row,
  ScreenSkeleton,
  SectionTitle,
  Segmented,
  type IconTone,
} from './ui';
import { WorksStrip } from './works';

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
 * Xizmat illyustratsiyasi nomidan (gilam, ko'rpa, divan…) — och pastel fonda.
 * Rangli gradient emas: illyustratsiya o'zi yetarli jonli.
 */
const SERVICE_EMOJI: [RegExp, string][] = [
  [/gilam|ковер|ковр|palas/i, '🧶'],
  [/parda|штор|tul/i, '🪟'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, '🛋️'],
  [/ko.?rpa|odeyal|одеял|yostiq|подуш/i, '🛏️'],
  [/kiyim|одежд|palto|kurtka/i, '👕'],
];
const SERVICE_TONES: IconTone[] = ['brand', 'amber', 'green', 'red'];
const serviceEmoji = (name: string) => SERVICE_EMOJI.find(([re]) => re.test(name))?.[1] ?? '🫧';

/**
 * Narxlar — botdagi «💰 Narxlar» bilan bir manbadan. Ikkala bajarish turi
 * bo'lsa almashtirgich: joyida yuvishning narxi boshqacha bo'lishi mumkin.
 */
export function PricesTab() {
  const { t, webApp } = useApp();
  const { data, isError, refetch } = useCatalog();
  const [mode, setMode] = useState<'workshop' | 'onSite'>('workshop');
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const both = data.workshop.length > 0 && data.onSite.length > 0;
  const list = both ? data[mode] : data.workshop.length ? data.workshop : data.onSite;

  return (
    <div className="pb-32">
      <Hero className="pb-16" image={heroImage(data)}>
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
          <Card>
            <CenterNote>{t('customerApp.prices.empty')}</CenterNote>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3.5" key={mode}>
            {list.map((s, i) => (
              <Reveal key={s.id} delay={i * 50}>
                <ServiceTile service={s} tone={SERVICE_TONES[i % SERVICE_TONES.length]} />
              </Reveal>
            ))}
          </div>
        )}
        <p className="flex items-center justify-center gap-1.5 px-4 text-center text-[13px] text-(--muted)">
          <Info className="size-4 shrink-0" />
          {t('customerApp.prices.note')}
        </p>
        {data.portfolio.length ? <WorksStrip works={data.portfolio.slice(0, 8)} /> : null}
      </div>
    </div>
  );
}

function ServiceTile({ service, tone }: { service: CustomerAppCatalogService; tone: IconTone }) {
  const { t } = useApp();
  const [amount, unit] = service.price ? splitPrice(service.price) : [null, null];
  return (
    <Card className="flex h-full flex-col p-4">
      <IconBadge emoji={serviceEmoji(service.name)} tone={tone} size={52} />
      <p className="mt-3 text-[15.5px] font-bold leading-snug">{service.name}</p>
      <div className="mt-auto pt-2">
        {amount ? (
          <p className="leading-tight">
            <span className="text-[19px] font-extrabold tabular-nums">{amount}</span>{' '}
            <span className="text-[12.5px] font-medium text-(--muted)">{unit}</span>
          </p>
        ) : (
          <Chip>{t('customerApp.prices.byAgreement')}</Chip>
        )}
      </div>
    </Card>
  );
}

/** «11 000 so‘m/m²» → ["11 000", "so‘m/m²"] — raqam katta, birlik kichik. */
function splitPrice(price: string): [string, string] {
  const m = price.match(/^([\d\s.,]+)\s*(.*)$/);
  return m ? [m[1].trim(), m[2]] : [price, ''];
}

/** Sarlavha foni — korxonaning eng so'nggi ishi (gilam rasmi). */
function heroImage(data: { portfolio: { after: string }[] }): string | null {
  const after = data.portfolio[0]?.after;
  return after ? mediaUrl(after) : null;
}

/**
 * Aloqa — HAMMASI ko'rinib turadi: har raqam (bosilsa qo'ng'iroq), har
 * tarmoq o'z `@nomi` bilan, manzil xarita va yo'nalish bilan, ish vaqti.
 * Faqat tarmoq nomini (`Telegram`) ko'rsatish yetmasdi — mijoz qaysi
 * akkauntga yozayotganini bilmasdi.
 */
export function ContactTab() {
  const { t, webApp } = useApp();
  const { data, isError, refetch } = useCatalog();
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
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
  const hasPlace = Boolean(c.address || c.location || c.hours);
  const empty = !phones.length && !c.socials.length && !hasPlace;

  return (
    <div className="pb-32">
      <Hero className="pb-20 pt-8" image={heroImage(data)}>
        <div className="flex flex-col items-center text-center">
          <Avatar name={c.name} size={76} />
          <h1 className="mt-3 text-[26px] font-extrabold tracking-tight">{c.name}</h1>
          {c.description ? (
            <p className="mt-1 max-w-xs text-[14px] text-white/85">{c.description}</p>
          ) : null}
          {c.openNow !== null ? (
            <Chip tone="glass" className="mt-3">
              <span
                className="size-2 rounded-full"
                style={{ background: c.openNow ? '#4ade80' : '#fda4af' }}
              />
              {c.openNow ? t('customerApp.contact.openNow') : t('customerApp.contact.closedNow')}
              {c.hours ? <span className="opacity-80">· {c.hours}</span> : null}
            </Chip>
          ) : null}
        </div>
      </Hero>

      <div className="relative z-10 mx-auto -mt-12 max-w-lg space-y-6 px-5">
        {phones.length ? (
          <Reveal>
            <Card className="px-4 py-1.5">
              {phones.map((p, i) => (
                <div key={p}>
                  {i > 0 ? <Divider /> : null}
                  <a
                    href={`tel:${p}`}
                    onClick={() => haptic(webApp, 'tap')}
                    className="ca-press flex items-center gap-3 py-3"
                  >
                    <IconBadge icon={Phone} tone="green" size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-bold tabular-nums">{formatPhoneDisplay(p)}</span>
                      <span className="block text-[13px] text-(--muted)">
                        {i === 0 ? t('customerApp.contact.mainPhone') : t('customerApp.contact.extraPhone')}
                      </span>
                    </span>
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ background: 'var(--success)' }}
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
          <Reveal delay={60}>
            <section>
              <SectionTitle>{t('customerApp.contact.socials')}</SectionTitle>
              {/* Qator — `@nom` TO'LIQ ko'rinsin (ikki ustunli kartada qirqilardi). */}
              <Card className="px-4 py-1.5">
                {c.socials.map((link, i) => (
                  <div key={link.kind}>
                    {i > 0 ? <Divider /> : null}
                    <button
                      type="button"
                      onClick={() => openSocial(link.kind, link.url)}
                      className="ca-press flex w-full items-center gap-3 py-3 text-left"
                    >
                      <IconBadge icon={SOCIAL_ICON[link.kind]} solid={socialGradient(link.kind)} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-all text-[16px] font-bold">{link.display}</span>
                        <span className="block text-[13px] text-(--muted)">
                          {SOCIAL_BRAND[link.kind] ?? t('customerApp.contact.website')}
                        </span>
                      </span>
                      <ArrowUpRight className="size-5 shrink-0 text-(--muted)" />
                    </button>
                  </div>
                ))}
              </Card>
            </section>
          </Reveal>
        ) : null}

        {hasPlace ? (
          <Reveal delay={120}>
            <section>
              <SectionTitle>{t('customerApp.contact.placeTitle')}</SectionTitle>
              <Card className="overflow-hidden p-0">
                {c.location ? <StaticMap lat={c.location.lat} lng={c.location.lng} /> : null}
                <div className="px-4 py-1.5">
                  {c.address ? (
                    <Row
                      before={<IconBadge icon={MapPin} tone="red" size={40} />}
                      title={c.address}
                      subtitle={t('customerApp.contact.addressHeader')}
                    />
                  ) : null}
                  {c.hours ? (
                    <>
                      {c.address ? <Divider /> : null}
                      <Row
                        before={<IconBadge icon={Clock} tone="amber" size={40} />}
                        title={c.hours}
                        subtitle={t('customerApp.contact.hours')}
                      />
                    </>
                  ) : null}
                </div>
                {mapUrl ? (
                  <div className="px-4 pb-4 pt-1">
                    <PrimaryButton variant="soft" onClick={() => openLink(mapUrl)}>
                      <Navigation className="size-5" />
                      {t('customerApp.contact.route')}
                    </PrimaryButton>
                  </div>
                ) : null}
              </Card>
            </section>
          </Reveal>
        ) : null}

        {data.portfolio.length ? (
          <Reveal delay={180}>
            <WorksStrip works={data.portfolio.slice(0, 8)} />
          </Reveal>
        ) : null}

        {empty ? (
          <Card>
            <CenterNote>{t('customerApp.contact.empty')}</CenterNote>
          </Card>
        ) : null}
      </div>
    </div>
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
