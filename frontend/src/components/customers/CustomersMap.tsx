import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronRight, MapPin, Phone, X } from 'lucide-react';
import {
  CUSTOMER_MAP_TONES,
  clusterByGrid,
  clusterTone,
  customerMapTone,
  useCustomerMapPoints,
  type CustomerMapPoint,
  type CustomerMapTone,
} from '@/modules/customers';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatMoney } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { getDefaultMapCenter, safeInvalidateMapSize } from '@/lib/map-utils';
import { useTranslation } from '@/i18n';

/** Guruhlash katagi (piksel): belgilar bir-birini yopmaydigan eng kichik oraliq. */
const CLUSTER_CELL_PX = 56;
const MAX_ZOOM = 19;

const TONE_BG: Record<CustomerMapTone, string> = {
  debt: 'bg-amber-500',
  open: 'bg-primary',
  idle: 'bg-slate-400',
};

function pointIcon(tone: CustomerMapTone, selected: boolean) {
  const size = selected ? 20 : 14;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="block rounded-full border-2 border-white shadow-md ${TONE_BG[tone]} ${
      selected ? 'ring-4 ring-primary/30' : ''
    }" style="width:${size}px;height:${size}px"></span>`,
  });
}

function clusterIcon(tone: CustomerMapTone, count: number) {
  const size = count < 10 ? 30 : count < 100 ? 36 : 44;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="flex items-center justify-center rounded-full border-2 border-white text-xs font-semibold text-white shadow-md ${TONE_BG[tone]}" style="width:${size}px;height:${size}px">${count}</span>`,
  });
}

function samePlace(items: CustomerMapPoint[]) {
  return items.every((p) => p.lat === items[0].lat && p.lng === items[0].lng);
}

export function CustomersMap({ params }: { params: Record<string, string> }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Ro'yxatning tartiblash parametrlari xaritaga ta'sir qilmaydi — kesh kaliti bekorga almashmasin.
  const { sortBy: _sortBy, sortOrder: _sortOrder, ...filters } = params;
  const { data, isLoading } = useCustomerMapPoints(filters);

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [selected, setSelected] = useState<CustomerMapPoint[]>([]);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const renderRef = useRef<() => void>(() => {});

  const points = data?.points ?? [];

  // Xarita bir marta yaratiladi.
  useEffect(() => {
    if (!container) return;
    const map = L.map(container, { zoomControl: true, maxZoom: MAX_ZOOM }).setView(
      getDefaultMapCenter(),
      11,
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: MAX_ZOOM,
    }).addTo(map);
    L.control.scale({ imperial: false, metric: true }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('moveend', () => renderRef.current());
    map.on('click', () => setSelected([]));
    mapRef.current = map;

    const onResize = () => safeInvalidateMapSize(map);
    window.addEventListener('resize', onResize);
    const timer = window.setTimeout(onResize, 150);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [container]);

  // Belgilar: faqat ko'rinib turgan joy, joriy zoom bo'yicha guruhlangan.
  renderRef.current = () => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const zoom = map.getZoom();
    const bounds = map.getBounds().pad(0.25);
    const selectedIds = new Set(selectedRef.current.map((p) => p.id));
    const projected = points
      .filter((p) => bounds.contains([p.lat, p.lng]))
      .map((p) => {
        const px = map.project([p.lat, p.lng], zoom);
        return { item: p, x: px.x, y: px.y };
      });

    for (const cluster of clusterByGrid(projected, CLUSTER_CELL_PX)) {
      const latLng = map.unproject([cluster.x, cluster.y], zoom);
      if (cluster.items.length === 1) {
        const point = cluster.items[0];
        L.marker([point.lat, point.lng], {
          icon: pointIcon(customerMapTone(point), selectedIds.has(point.id)),
          keyboard: false,
        })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            setSelected([point]);
          })
          .addTo(layer);
        continue;
      }
      L.marker(latLng, {
        icon: clusterIcon(clusterTone(cluster.items), cluster.items.length),
        keyboard: false,
      })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          // Bir binodagi mijozlarni zoom ajratmaydi — ro'yxat ochiladi.
          if (samePlace(cluster.items) || map.getZoom() >= MAX_ZOOM - 1) {
            setSelected(cluster.items);
            return;
          }
          map.fitBounds(
            L.latLngBounds(cluster.items.map((p) => [p.lat, p.lng] as [number, number])),
            { padding: [48, 48], maxZoom: MAX_ZOOM },
          );
        })
        .addTo(layer);
    }
  };

  // Ma'lumot (filtr) o'zgarsa — hamma nuqtani sig'diramiz.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setSelected([]);
    if (points.length > 0) {
      map.fitBounds(
        L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])),
        { padding: [40, 40], maxZoom: 15 },
      );
    }
    renderRef.current();
    // `points` massivi faqat yangi javobda almashadi.
  }, [points, container]);

  // Tanlangan nuqta kattalashadi.
  useEffect(() => {
    renderRef.current();
  }, [selected]);

  const shown = points.length;
  const missing = data?.missingLocation ?? 0;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/50 px-4 py-3">
        <p className="text-sm font-medium">
          {isLoading
            ? t('common.loading')
            : shown > 0
              ? t('customers.map.summary', { count: shown })
              : t('customers.map.summaryNone')}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {CUSTOMER_MAP_TONES.map((tone) => (
            <span key={tone} className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 rounded-full ${TONE_BG[tone]}`} />
              {t(`customers.map.tone.${tone}`)}
            </span>
          ))}
        </div>
      </div>

      <div className="relative">
        <div ref={setContainer} className="z-0 h-[65vh] min-h-[420px] w-full" />
        {isLoading ? (
          <div className="absolute inset-0 z-[500] flex items-center justify-center bg-background/60">
            <LoadingState bare />
          </div>
        ) : null}
        {selected.length > 0 ? (
          <div className="absolute bottom-3 left-3 z-[500] w-[min(340px,calc(100%-24px))]">
            <SelectionCard
              items={selected}
              onPick={(p) => setSelected([p])}
              onClose={() => setSelected([])}
              onOpen={(id) => navigate(`/customers/${id}`)}
            />
          </div>
        ) : null}
      </div>

      {missing > 0 || data?.truncated ? (
        <div className="space-y-2 border-t border-border/50 px-4 py-3">
          {missing > 0 ? (
            <InfoCallout tone="info" icon={MapPin}>
              {t('customers.map.missing', { count: missing })}
            </InfoCallout>
          ) : null}
          {data?.truncated ? (
            <InfoCallout tone="warning">
              {t('customers.map.truncated', { count: shown })}
            </InfoCallout>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function SelectionCard({
  items,
  onPick,
  onClose,
  onOpen,
}: {
  items: CustomerMapPoint[];
  onPick: (p: CustomerMapPoint) => void;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const closeButton = (
    <button
      type="button"
      onClick={onClose}
      aria-label={t('common.actions.close')}
      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <X className="size-4" />
    </button>
  );

  if (items.length > 1) {
    return (
      <Card className="max-h-[50vh] overflow-hidden p-0 shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
          <p className="text-sm font-semibold">{t('customers.map.here', { count: items.length })}</p>
          {closeButton}
        </div>
        <ul className="max-h-[40vh] divide-y divide-border/50 overflow-y-auto">
          {items.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-muted/60"
              >
                <span className={`size-2.5 shrink-0 rounded-full ${TONE_BG[customerMapTone(p)]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.fullName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatPhoneOrDash(p.phoneNumber)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  const p = items[0];
  return (
    <Card className="space-y-3 p-4 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="truncate font-semibold">{p.fullName}</p>
          <a
            href={`tel:${p.phoneNumber}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <Phone className="size-3.5" />
            {formatPhoneOrDash(p.phoneNumber)}
          </a>
        </div>
        {closeButton}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <CustomerSegmentBadge segment={p.segment} />
        {p.debtBalance > 0 ? (
          <span className="font-semibold text-amber-600">
            {t('customers.map.debt', { amount: formatMoney(p.debtBalance) })}
          </span>
        ) : null}
        {p.openOrders > 0 ? (
          <span className="text-muted-foreground">
            {t('customers.map.openOrders', { count: p.openOrders })}
          </span>
        ) : null}
      </div>
      {p.address ? <p className="line-clamp-2 text-sm text-muted-foreground">{p.address}</p> : null}
      <Button size="sm" className="w-full" onClick={() => onOpen(p.id)}>
        {t('customers.map.open')}
      </Button>
    </Card>
  );
}
