import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, MapPin, Phone } from 'lucide-react';
import { buildMapLink, configureLeafletIcons } from '@/lib/map-utils';
import { customerAppApi, type CustomerAppCatalogService } from '@/modules/customer-app';
import { CenterNote, Retry, haptic, useApp } from './shared';
import { Cell, IconTile, ScreenSkeleton, Section, TILE } from './ui';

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
 * bo'lsa ikki bo'lim: joyida yuvishning narxi boshqacha bo'lishi mumkin.
 */
export function PricesTab() {
  const { t } = useApp();
  const { data, isError, refetch } = useCatalog();
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const both = data.workshop.length > 0 && data.onSite.length > 0;

  return (
    <div className="space-y-6">
      <h1 className="px-1 pt-2 text-[28px] font-bold leading-tight">
        {t('customerApp.tabs.prices')}
      </h1>
      {!data.workshop.length && !data.onSite.length ? (
        <CenterNote>{t('customerApp.prices.empty')}</CenterNote>
      ) : null}
      {data.workshop.length ? (
        <PriceSection
          header={both ? t('customerApp.prices.workshop') : undefined}
          footer={!data.onSite.length || !both ? t('customerApp.prices.note') : undefined}
          services={data.workshop}
        />
      ) : null}
      {data.onSite.length ? (
        <PriceSection
          header={both ? t('customerApp.prices.onSite') : undefined}
          footer={t('customerApp.prices.note')}
          services={data.onSite}
        />
      ) : null}
    </div>
  );
}

function PriceSection({
  header,
  footer,
  services,
}: {
  header?: string;
  footer?: string;
  services: CustomerAppCatalogService[];
}) {
  const { t } = useApp();
  return (
    <Section header={header} footer={footer}>
      {services.map((s) => (
        <Cell
          key={s.id}
          title={s.name}
          after={
            s.price ? (
              <span className="text-[15px] font-medium text-(--app-text) tabular-nums">
                {s.price}
              </span>
            ) : (
              <span className="text-[15px]">{t('customerApp.prices.byAgreement')}</span>
            )
          }
        />
      ))}
    </Section>
  );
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

  return (
    <div className="space-y-6">
      <header className="tg-in px-1 pt-2">
        <h1 className="text-[28px] font-bold leading-tight">{c.name}</h1>
        {c.description ? (
          <p className="mt-1 text-[15px] text-(--app-hint)">{c.description}</p>
        ) : null}
      </header>

      {c.phone || c.hours ? (
        <Section>
          {c.phone ? (
            <Cell
              href={`tel:${c.phone}`}
              before={<IconTile icon={Phone} color={TILE.green} />}
              title={t('customerApp.call')}
              subtitle={c.phone}
              chevron
            />
          ) : null}
          {c.hours ? (
            <Cell
              before={<IconTile icon={Clock} color={TILE.orange} />}
              title={t('customerApp.contact.hours')}
              subtitle={c.hours}
              after={
                c.openNow !== null ? (
                  <span
                    className="rounded-full px-2.5 py-1 text-[13px] font-medium"
                    style={
                      c.openNow
                        ? { background: 'rgba(52,199,89,0.15)', color: '#34c759' }
                        : { background: 'color-mix(in srgb, var(--app-hint) 18%, transparent)' }
                    }
                  >
                    {c.openNow
                      ? t('customerApp.contact.openNow')
                      : t('customerApp.contact.closedNow')}
                  </span>
                ) : null
              }
            />
          ) : null}
        </Section>
      ) : null}

      {c.address || c.location ? (
        <Section header={t('customerApp.contact.addressHeader')}>
          {c.location ? <StaticMap lat={c.location.lat} lng={c.location.lng} /> : null}
          <Cell
            before={<IconTile icon={MapPin} color={TILE.red} />}
            title={c.address ?? t('customerApp.contact.openMap')}
            subtitle={c.location && c.address ? t('customerApp.contact.openMap') : undefined}
            onClick={
              c.location ? () => openLink(buildMapLink(c.location!.lat, c.location!.lng)) : undefined
            }
            chevron={Boolean(c.location)}
          />
        </Section>
      ) : null}

      {!c.phone && !c.address && !c.location && !c.hours ? (
        <CenterNote>{t('customerApp.contact.empty')}</CenterNote>
      ) : null}
    </div>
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
  return <div ref={ref} className="h-44 bg-(--app-bg)" />;
}
