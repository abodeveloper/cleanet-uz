import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ChevronRight,
  Maximize2,
  MapPin,
  Minimize2,
  Navigation,
  Phone,
  Plus,
  ScanSearch,
  X,
} from 'lucide-react';
import {
  CUSTOMER_MAP_TONES,
  clusterByGrid,
  clusterHasDebt,
  countDistanceBands,
  customerMapTone,
  distanceMeters,
  useCustomerMapPoints,
  type CustomerMapCompany,
  type CustomerMapPoint,
  type CustomerMapTone,
} from '@/modules/customers';
import { distanceText } from '@/modules/attendance/attendance-text';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn, formatMoney } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import {
  buildRouteLink,
  getDefaultMapCenter,
  safeInvalidateMapSize,
} from '@/lib/map-utils';
import { canCreateOrder } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { useNavigationApp } from '@/modules/companies';
import { useTranslation } from '@/i18n';

/** Guruhlash katagi (piksel): belgilar bir-birini yopmaydigan eng kichik oraliq. */
const CLUSTER_CELL_PX = 56;
const MAX_ZOOM = 19;

const TONE_BG: Record<CustomerMapTone, string> = {
  debt: 'bg-amber-500',
  open: 'bg-primary',
  idle: 'bg-slate-400',
};

/** Korxona belgisi — uycha, mijoz nuqtalaridan shakli bilan ajralib turadi. */
const WORKSHOP_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>';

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

function clusterIcon(count: number, hasDebt: boolean) {
  const size = count < 10 ? 30 : count < 100 ? 36 : 44;
  const debtDot = hasDebt
    ? `<span class="absolute -right-0.5 -top-0.5 block size-3 rounded-full border-2 border-white ${TONE_BG.debt}"></span>`
    : '';
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="relative flex items-center justify-center rounded-full border-2 border-white bg-slate-700 text-xs font-semibold text-white shadow-md" style="width:${size}px;height:${size}px">${count}${debtDot}</span>`,
  });
}

function workshopIcon() {
  return L.divIcon({
    className: '',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<span class="flex size-[34px] items-center justify-center rounded-xl border-2 border-white bg-rose-600 text-white shadow-lg">${WORKSHOP_SVG}</span>`,
  });
}

function samePlace(items: CustomerMapPoint[]) {
  return items.every((p) => p.lat === items[0].lat && p.lng === items[0].lng);
}

type LatLng = [number, number];

export function CustomersMap({
  params,
  onShowMissing,
}: {
  params: Record<string, string>;
  /** Joyi kiritilmagan mijozlarni ro'yxatda ochish. */
  onShowMissing: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role);
  // Ro'yxatning tartiblash parametrlari xaritaga ta'sir qilmaydi — kesh kaliti bekorga almashmasin.
  const { sortBy: _sortBy, sortOrder: _sortOrder, ...filters } = params;
  const { data, isLoading } = useCustomerMapPoints(filters);

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const workshopLayerRef = useRef<L.LayerGroup | null>(null);
  const points = useMemo(() => data?.points ?? [], [data]);
  const company = data?.company ?? null;
  const workshop = company?.location ?? null;

  // Tanlov qaysi javobga tegishli ekani bilan saqlanadi: filtr o'zgarsa
  // eski mijozning kartasi yangi xarita ustida qolib ketmasin.
  const [selection, setSelection] = useState<{ items: CustomerMapPoint[]; of: CustomerMapPoint[] }>({
    items: [],
    of: [],
  });
  const selected = useMemo(
    () => (selection.of === points ? selection.items : []),
    [selection, points],
  );
  const setSelected = useCallback(
    (items: CustomerMapPoint[]) => setSelection({ items, of: points }),
    [points],
  );
  const setSelectedRef = useRef(setSelected);
  const renderRef = useRef<() => void>(() => {});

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
    workshopLayerRef.current = L.layerGroup().addTo(map);
    map.on('moveend', () => renderRef.current());
    map.on('click', () => setSelectedRef.current([]));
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
      workshopLayerRef.current = null;
    };
  }, [container]);

  // Belgilar: faqat ko'rinib turgan joy, joriy zoom bo'yicha guruhlangan.
  const renderMarkers = useCallback(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const zoom = map.getZoom();
    const bounds = map.getBounds().pad(0.25);
    const selectedIds = new Set(selected.map((p) => p.id));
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
        icon: clusterIcon(cluster.items.length, clusterHasDebt(cluster.items)),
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
            L.latLngBounds(cluster.items.map((p) => [p.lat, p.lng] as LatLng)),
            { padding: [48, 48], maxZoom: MAX_ZOOM },
          );
        })
        .addTo(layer);
    }
  }, [points, selected, setSelected]);

  // `moveend` tinglovchisi doim eng so'nggi funksiyani chaqirsin.
  useLayoutEffect(() => {
    renderRef.current = renderMarkers;
    setSelectedRef.current = setSelected;
    renderMarkers();
  }, [renderMarkers, setSelected]);

  // Korxona belgisi — guruhlanmaydi va doim ustda. Nom yorlig'i faqat
  // sichqoncha kelganda: doim ochiq yorliq shahar markazidagi guruhlarni yopardi.
  useEffect(() => {
    const layer = workshopLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!workshop) return;
    const label = document.createElement('span');
    label.textContent = company?.name || t('customers.map.workshop');
    L.marker([workshop.lat, workshop.lng], {
      icon: workshopIcon(),
      keyboard: false,
      zIndexOffset: 1000,
    })
      .bindTooltip(label, { direction: 'bottom', offset: [0, 16] })
      .addTo(layer);
  }, [workshop, company?.name, container, t]);

  const fitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const all: LatLng[] = points.map((p) => [p.lat, p.lng]);
    if (workshop) all.push([workshop.lat, workshop.lng]);
    if (all.length === 0) return;
    if (all.length === 1) map.setView(all[0], 15);
    else map.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 15 });
  }, [points, workshop]);

  // Ma'lumot (filtr) o'zgarsa — hamma nuqtani sig'diramiz.
  useEffect(() => {
    fitAll();
  }, [fitAll, container]);

  // Katta ko'rinish: o'lcham o'zgargach Leaflet qayta o'lchaydi; Esc yopadi.
  useEffect(() => {
    const timer = window.setTimeout(() => safeInvalidateMapSize(mapRef.current), 60);
    if (!expanded) return () => window.clearTimeout(timer);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [expanded]);

  const shown = points.length;
  const missing = data?.missingLocation ?? 0;
  const bands = workshop && shown > 0 ? countDistanceBands(points, workshop) : null;
  const showWorkshopHint = !isLoading && company && !workshop && role === 'company_admin';

  return (
    <Card
      className={cn(
        'overflow-hidden p-0',
        expanded && 'fixed inset-0 z-[60] flex flex-col gap-0 rounded-none border-0',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/50 px-4 py-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">
            {isLoading
              ? t('common.loading')
              : shown > 0
                ? t('customers.map.summary', { count: shown })
                : t('customers.map.summaryNone')}
          </p>
          {bands ? (
            <p className="text-xs text-muted-foreground">
              {t('customers.map.bands', bands)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {CUSTOMER_MAP_TONES.map((tone) => (
            <span key={tone} className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 rounded-full ${TONE_BG[tone]}`} />
              {t(`customers.map.tone.${tone}`)}
            </span>
          ))}
          {workshop ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-rose-600" />
              {t('customers.map.workshop')}
            </span>
          ) : null}
        </div>
      </div>

      <div className={cn('relative', expanded ? 'min-h-0 flex-1' : 'h-[65vh] min-h-[420px]')}>
        {/* Sinf O'ZGARMAS: Leaflet bu elementga o'z sinflarini qo'shadi va
            React className'ni qayta yozsa ular o'chib, xarita bo'shab qolardi. */}
        <div ref={setContainer} className="absolute inset-0 z-0" />
        <div className="absolute right-3 top-3 z-[500] flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="bg-card text-foreground shadow-md hover:bg-muted"
            onClick={fitAll}
            disabled={shown === 0 && !workshop}
            title={t('customers.map.fitAll')}
          >
            <ScanSearch className="size-4" />
            <span className="hidden sm:inline">{t('customers.map.fitAll')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="bg-card text-foreground shadow-md hover:bg-muted"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? t('customers.map.collapse') : t('customers.map.expand')}
          >
            {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            <span className="hidden sm:inline">
              {expanded ? t('customers.map.collapse') : t('customers.map.expand')}
            </span>
          </Button>
        </div>
        {isLoading ? (
          <div className="absolute inset-0 z-[500] flex items-center justify-center bg-background/60">
            <LoadingState bare />
          </div>
        ) : null}
        {selected.length > 0 ? (
          <div className="absolute bottom-3 left-3 z-[500] w-[min(340px,calc(100%-24px))]">
            <SelectionCard
              items={selected}
              company={company}
              canOrder={canCreateOrder(role)}
              onPick={(p) => setSelected([p])}
              onClose={() => setSelected([])}
              onNavigate={navigate}
            />
          </div>
        ) : null}
      </div>

      {!expanded && (missing > 0 || data?.truncated || showWorkshopHint) ? (
        <div className="space-y-2 border-t border-border/50 px-4 py-3">
          {missing > 0 ? (
            <InfoCallout tone="info" icon={MapPin}>
              <span>{t('customers.map.missing', { count: missing })} </span>
              <button
                type="button"
                onClick={onShowMissing}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t('customers.map.showMissing')}
              </button>
            </InfoCallout>
          ) : null}
          {showWorkshopHint ? (
            <InfoCallout tone="info">
              <span>{t('customers.map.noWorkshop')} </span>
              <Link
                to="/settings?tab=attendance"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t('customers.map.noWorkshopLink')}
              </Link>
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
  company,
  canOrder,
  onPick,
  onClose,
  onNavigate,
}: {
  items: CustomerMapPoint[];
  company: CustomerMapCompany | null;
  canOrder: boolean;
  onPick: (p: CustomerMapPoint) => void;
  onClose: () => void;
  onNavigate: (to: string) => void;
}) {
  const { t } = useTranslation();
  const navigationApp = useNavigationApp();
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
  const distance = company?.location ? distanceText(distanceMeters(company.location, p)) : null;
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
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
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
      {p.address || distance ? (
        <div className="space-y-0.5 text-sm text-muted-foreground">
          {p.address ? <p className="line-clamp-2">{p.address}</p> : null}
          {distance ? (
            <p>{t('customers.map.fromWorkshop', { distance: t(distance.key, distance.params) })}</p>
          ) : null}
        </div>
      ) : null}
      <div className="flex gap-2">
        {canOrder ? (
          <Button
            size="sm"
            className="flex-1"
            onClick={() => onNavigate(`/orders/new?customerId=${encodeURIComponent(p.id)}`)}
          >
            <Plus className="size-4" />
            {t('customers.map.newOrder')}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={() => onNavigate(`/customers/${p.id}`)}
        >
          {t('customers.map.open')}
        </Button>
        <Button size="sm" variant="outline" asChild title={t(`customers.map.route.${navigationApp}`)}>
          <a href={buildRouteLink(p.lat, p.lng, navigationApp)} target="_blank" rel="noreferrer">
            <Navigation className="size-4" />
            <span className="sr-only">{t(`customers.map.route.${navigationApp}`)}</span>
          </a>
        </Button>
      </div>
    </Card>
  );
}
