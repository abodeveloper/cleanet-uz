import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, MapPin, Navigation, Phone, Send, Sparkles } from 'lucide-react';
import { buildMapLink, configureLeafletIcons } from '@/lib/map-utils';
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
  InstagramGlyph,
  Reveal,
  Row,
  ScreenSkeleton,
  Segmented,
} from './ui';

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

/** Xizmatga rang — kartalar to'rida bir xil ko'rinmasin. */
const CYCLE = [GRADIENTS.blue, GRADIENTS.violet, GRADIENTS.teal, GRADIENTS.orange, GRADIENTS.pink, GRADIENTS.green];
const SERVICE_EMOJI: [RegExp, string][] = [
  [/gilam|ковер|ковр|palas/i, '🧶'],
  [/parda|штор|tul/i, '🪟'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, '🛋️'],
  [/ko.?rpa|odeyal|одеял|yostiq|подуш/i, '🛏️'],
  [/kiyim|одежд|palto|kurtka/i, '👕'],
];
const serviceEmoji = (name: string) => SERVICE_EMOJI.find(([re]) => re.test(name))?.[1] ?? '✨';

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
          <Card>
            <CenterNote>{t('customerApp.prices.empty')}</CenterNote>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3.5" key={mode}>
            {list.map((s, i) => (
              <Reveal key={s.id} delay={i * 50}>
                <ServiceTile service={s} gradient={CYCLE[i % CYCLE.length]} />
              </Reveal>
            ))}
          </div>
        )}
        <p className="flex items-center justify-center gap-1.5 px-4 text-center text-[13px] text-(--muted)">
          <Sparkles className="size-4" />
          {t('customerApp.prices.note')}
        </p>
      </div>
    </div>
  );
}

function ServiceTile({
  service,
  gradient,
}: {
  service: CustomerAppCatalogService;
  gradient: string;
}) {
  const { t } = useApp();
  const [amount, unit] = service.price ? splitPrice(service.price) : [null, null];
  return (
    <Card className="flex h-full flex-col p-4">
      <span
        className="flex size-12 items-center justify-center rounded-[16px] text-[24px]"
        style={{ background: gradient, boxShadow: '0 8px 18px -8px rgba(15,23,42,.35)' }}
        aria-hidden
      >
        {serviceEmoji(service.name)}
      </span>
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
  const openTelegram = (url: string) => {
    haptic(webApp, 'tap');
    if (webApp.openTelegramLink) webApp.openTelegramLink(url);
    else openLink(url);
  };

  return (
    <div className="pb-32">
      <Hero className="pb-20 pt-8">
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
            </Chip>
          ) : null}
        </div>
      </Hero>

      <div className="relative z-10 mx-auto -mt-12 max-w-lg space-y-5 px-5">
        <Reveal>
          {/* Toq sonda oxirgi katak to'liq kenglikda — yonida bo'sh joy qolmasin. */}
          <div className="grid grid-cols-2 gap-3.5 [&>*:last-child:nth-child(odd)]:col-span-2">
            {c.phone ? (
              <a
                href={`tel:${c.phone}`}
                onClick={() => haptic(webApp, 'tap')}
                className="ca-press flex flex-col items-center gap-2 rounded-[22px] bg-(--card) py-4 shadow-(--shadow)"
              >
                <IconBadge icon={Phone} gradient={GRADIENTS.green} size={48} />
                <span className="text-[14px] font-bold">{t('customerApp.call')}</span>
              </a>
            ) : null}
            {mapUrl ? (
              <button
                type="button"
                onClick={() => openLink(mapUrl)}
                className="ca-press flex flex-col items-center gap-2 rounded-[22px] bg-(--card) py-4 shadow-(--shadow)"
              >
                <IconBadge icon={Navigation} gradient={GRADIENTS.blue} size={48} />
                <span className="text-[14px] font-bold">{t('customerApp.contact.route')}</span>
              </button>
            ) : null}
            {c.telegram ? (
              <SocialTile
                icon={<IconBadge icon={Send} gradient={GRADIENTS.telegram} size={48} />}
                label="Telegram"
                onClick={() => openTelegram(c.telegram!.url)}
              />
            ) : null}
            {c.instagram ? (
              <SocialTile
                icon={<IconBadge icon={InstagramGlyph} gradient={GRADIENTS.instagram} size={48} />}
                label="Instagram"
                onClick={() => openLink(c.instagram!.url)}
              />
            ) : null}
          </div>
        </Reveal>

        {c.phone || c.hours || c.address || c.telegram || c.instagram ? (
          <Reveal delay={80}>
            <Card className="px-4 py-1.5">
              {c.phone ? (
                <Row
                  href={`tel:${c.phone}`}
                  before={<IconBadge icon={Phone} gradient={GRADIENTS.green} size={40} />}
                  title={c.phone}
                  subtitle={t('customerApp.contact.phone')}
                />
              ) : null}
              {c.phones.map((p) => (
                <div key={p}>
                  <Divider />
                  <Row
                    href={`tel:${p}`}
                    before={<IconBadge icon={Phone} gradient={GRADIENTS.green} size={40} />}
                    title={p}
                    subtitle={t('customerApp.contact.phone')}
                  />
                </div>
              ))}
              {c.telegram ? (
                <>
                  <Divider />
                  <Row
                    before={<IconBadge icon={Send} gradient={GRADIENTS.telegram} size={40} />}
                    title={`@${c.telegram.handle}`}
                    subtitle="Telegram"
                    onClick={() => openTelegram(c.telegram!.url)}
                    chevron
                  />
                </>
              ) : null}
              {c.instagram ? (
                <>
                  <Divider />
                  <Row
                    before={<IconBadge icon={InstagramGlyph} gradient={GRADIENTS.instagram} size={40} />}
                    title={`@${c.instagram.handle}`}
                    subtitle="Instagram"
                    onClick={() => openLink(c.instagram!.url)}
                    chevron
                  />
                </>
              ) : null}
              {c.hours ? (
                <>
                  {c.phone || c.telegram || c.instagram ? <Divider /> : null}
                  <Row
                    before={<IconBadge icon={Clock} gradient={GRADIENTS.orange} size={40} />}
                    title={c.hours}
                    subtitle={t('customerApp.contact.hours')}
                  />
                </>
              ) : null}
              {c.address ? (
                <>
                  {c.phone || c.hours || c.telegram || c.instagram ? <Divider /> : null}
                  <Row
                    before={<IconBadge icon={MapPin} gradient={GRADIENTS.pink} size={40} />}
                    title={c.address}
                    subtitle={t('customerApp.contact.addressHeader')}
                    onClick={mapUrl ? () => openLink(mapUrl) : undefined}
                    chevron={Boolean(mapUrl)}
                  />
                </>
              ) : null}
            </Card>
          </Reveal>
        ) : null}

        {c.location ? (
          <Reveal delay={140}>
            <div className="overflow-hidden rounded-[26px] shadow-(--shadow)">
              <StaticMap lat={c.location.lat} lng={c.location.lng} />
            </div>
          </Reveal>
        ) : null}

        {!c.phone && !c.address && !c.location && !c.hours && !c.telegram && !c.instagram ? (
          <Card>
            <CenterNote>{t('customerApp.contact.empty')}</CenterNote>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function SocialTile({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ca-press flex flex-col items-center gap-2 rounded-[22px] bg-(--card) py-4 shadow-(--shadow)"
    >
      {icon}
      <span className="text-[14px] font-bold">{label}</span>
    </button>
  );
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
