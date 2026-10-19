import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, MapPin, Navigation, Phone } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { buildMapLink, configureLeafletIcons } from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppCatalogService } from '@/modules/customer-app';
import { Card, CardTitle, CenterNote, Retry, useApp } from './shared';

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
  if (!data) return <LoadingState />;
  const both = data.workshop.length > 0 && data.onSite.length > 0;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('customerApp.tabs.prices')}</h1>
      {!data.workshop.length && !data.onSite.length ? (
        <CenterNote>{t('customerApp.prices.empty')}</CenterNote>
      ) : null}
      {data.workshop.length ? (
        <PriceList
          title={both ? t('customerApp.prices.workshop') : null}
          services={data.workshop}
        />
      ) : null}
      {data.onSite.length ? (
        <PriceList
          title={both ? t('customerApp.prices.onSite') : null}
          services={data.onSite}
        />
      ) : null}
      <p className="px-1 text-xs text-muted-foreground">{t('customerApp.prices.note')}</p>
    </div>
  );
}

function PriceList({
  title,
  services,
}: {
  title: string | null;
  services: CustomerAppCatalogService[];
}) {
  const { t } = useApp();
  return (
    <Card className="p-0">
      {title ? (
        <div className="px-4 pt-4">
          <CardTitle>{title}</CardTitle>
        </div>
      ) : null}
      <ul className={cn('divide-y divide-border', !title && 'pt-1')}>
        {services.map((s) => (
          <li key={s.id} className="flex items-baseline justify-between gap-3 px-4 py-3">
            <span className="font-medium">{s.name}</span>
            <span
              className={cn(
                'shrink-0 text-right text-sm',
                s.price ? 'font-semibold tabular-nums' : 'text-muted-foreground',
              )}
            >
              {s.price ?? t('customerApp.prices.byAgreement')}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ContactTab() {
  const { t, webApp } = useApp();
  const { data, isError, refetch } = useCatalog();
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;
  const c = data.contact;
  const openLink = (url: string) =>
    webApp.openLink ? webApp.openLink(url) : window.open(url, '_blank');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">{c.name}</h1>
        {c.description ? (
          <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
        ) : null}
      </div>

      {c.hours ? (
        <Card className="flex items-center gap-3">
          <Clock className="size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">{t('customerApp.contact.hours')}</p>
            <p className="font-medium">{c.hours}</p>
          </div>
          {c.openNow !== null ? (
            <span
              className={cn(
                'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
                c.openNow
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {c.openNow ? t('customerApp.contact.openNow') : t('customerApp.contact.closedNow')}
            </span>
          ) : null}
        </Card>
      ) : null}

      {c.phone ? (
        <Button asChild size="lg" className="w-full">
          <a href={`tel:${c.phone}`}>
            <Phone className="size-4" />
            {t('customerApp.call')} · {c.phone}
          </a>
        </Button>
      ) : null}

      {c.address || c.location ? (
        <Card className="space-y-3">
          {c.address ? (
            <p className="flex items-start gap-2 text-sm">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {c.address}
            </p>
          ) : null}
          {c.location ? (
            <>
              <StaticMap lat={c.location.lat} lng={c.location.lng} />
              <Button
                variant="outline"
                className="w-full"
                onClick={() => openLink(buildMapLink(c.location!.lat, c.location!.lng))}
              >
                <Navigation className="size-4" />
                {t('customerApp.contact.openMap')}
              </Button>
            </>
          ) : null}
        </Card>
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
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);
      L.marker([lat, lng]).addTo(map);
      return () => {
        map.remove();
      };
    } catch {
      setFailed(true);
    }
  }, [lat, lng]);
  if (failed) return null;
  return <div ref={ref} className="h-40 overflow-hidden rounded-xl bg-muted" />;
}
