import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Car, Maximize2, Minimize2, Phone, Route, ScanSearch } from 'lucide-react';
import {
  driverMapState,
  minutesSince,
  sortDriversForMap,
  useDriverDayHistory,
  useDriversLive,
  useVehicleDayHistory,
  vehicleMapState,
  vehiclePosition,
  type DriverMapState,
  type LiveDriver,
  type Vehicle,
} from '@/modules/driver-tracking';
import { VEHICLE_BG, vehicleIcon } from '@/components/vehicles/vehicle-marker';
import { vehicleStatus } from '@/modules/driver-tracking';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { escapeHtml, workshopIcon } from '@/components/maps/map-markers';
import { cn } from '@/lib/utils';
import { getDefaultMapCenter, safeInvalidateMapSize } from '@/lib/map-utils';
import { useTranslation } from '@/i18n';
import { PlateNumber } from "@/components/vehicles/PlateNumber";

const MAX_ZOOM = 19;
type LatLng = [number, number];

const STATE_BG: Record<DriverMapState, string> = {
  live: 'bg-primary',
  stale: 'bg-amber-500',
  noSignal: 'bg-amber-500',
  idle: 'bg-slate-400',
};

/** Ro'yxat va xaritada tanlangan narsa: haydovchi (telefon) yoki mashina (tracker). */
type Selection = { kind: 'driver' | 'vehicle'; id: string } | null;

/** Yo'l chizig'i — brend yashili (Leaflet CSS o'zgaruvchisini o'qimaydi). */
const ROUTE_COLOR = '#10b981';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

function driverIcon(driver: LiveDriver, state: DriverMapState, selected: boolean) {
  const size = selected ? 42 : 36;
  const name = escapeHtml(driver.fullName.split(/\s+/)[0] ?? driver.fullName);
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="relative flex flex-col items-center">
      <span class="flex items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-lg ${STATE_BG[state]} ${
        selected ? 'ring-4 ring-primary/30' : ''
      } ${state === 'idle' ? 'opacity-70' : ''}" style="width:${size}px;height:${size}px">${escapeHtml(initials(driver.fullName))}</span>
      <span class="mt-0.5 whitespace-nowrap rounded-md bg-card/95 px-1.5 py-px text-[11px] font-semibold text-foreground shadow">${name}</span>
    </span>`,
  });
}

function destinationIcon(orderNumber: number) {
  return L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<span class="flex size-7 items-center justify-center rounded-full border-2 border-white bg-sky-600 text-[10px] font-bold text-white shadow-md">#${orderNumber}</span>`,
  });
}

/** Har 30 soniyada «hozir» — «N daqiqa oldin» matni so'rovsiz ham yangilansin. */
function useNow(stepMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), stepMs);
    return () => window.clearInterval(id);
  }, [stepMs]);
  return now;
}

/** Toshkent biznes kuni — `YYYY-MM-DD`. */
function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

export function DriversMap() {
  const { t } = useTranslation();
  const { data, isLoading } = useDriversLive();
  const now = useNow();
  const [selection, setSelection] = useState<Selection>(null);
  const [expanded, setExpanded] = useState(false);
  const selectedId = selection?.kind === 'driver' ? selection.id : null;
  const selectedVehicleId = selection?.kind === 'vehicle' ? selection.id : null;
  const setSelectedId = (id: string) => setSelection({ kind: 'driver', id });
  const driverHistory = useDriverDayHistory(selectedId, todayKey());
  const vehicleHistory = useVehicleDayHistory(selectedVehicleId, todayKey());
  const history = selection?.kind === 'vehicle' ? vehicleHistory : driverHistory;

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const driversLayer = useRef<L.LayerGroup | null>(null);
  const vehiclesLayer = useRef<L.LayerGroup | null>(null);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  const workshopLayer = useRef<L.LayerGroup | null>(null);
  const fittedOnce = useRef(false);

  // Trackerli mashinaga biriktirilgan haydovchi mashina orqali ko'rinadi —
  // telefon nuqtasi ham chizilsa bitta odam xaritada ikki joyda turardi.
  const vehicles = useMemo(
    () => (data?.vehicles ?? []).filter((v) => v.tracker),
    [data],
  );
  const driverById = useMemo(
    () => new Map((data?.drivers ?? []).map((d) => [d.id, d])),
    [data],
  );
  const drivers = useMemo(() => {
    const inVehicle = new Set(vehicles.map((v) => v.driver?.id).filter(Boolean));
    return sortDriversForMap(
      (data?.drivers ?? []).filter((d) => !inVehicle.has(d.id)),
      now,
    );
  }, [data, vehicles, now]);
  const workshop = data?.company.location ?? null;
  const selected = drivers.find((d) => d.id === selectedId) ?? null;
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? null;
  /** Tanlangan narsaning boradigan buyurtmalari va joyi — xaritadagi chiziqlar uchun. */
  const focus = selected
    ? { orders: selected.orders, from: selected.onRoad ? selected.last : null }
    : selectedVehicle
      ? {
          orders: selectedVehicle.driver
            ? (driverById.get(selectedVehicle.driver.id)?.orders ?? [])
            : [],
          from: vehiclePosition(selectedVehicle),
        }
      : null;

  // Xarita `useLayoutEffect` da yaratiladi — belgilar ham layout effektda
  // chiziladi va React ularni oddiy `useEffect` dan OLDIN bajaradi. Avval
  // xarita `useEffect` da edi: birinchi chizishda qatlam hali yo'q, belgilar
  // jimgina tashlanar va faqat keyingi yangilanishda (30 s) paydo bo'lardi —
  // sahifa ochilganda mashinalar «birdaniga ko'rinmasdi» (foydalanuvchi topgan).
  useLayoutEffect(() => {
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
    routeLayer.current = L.layerGroup().addTo(map);
    workshopLayer.current = L.layerGroup().addTo(map);
    driversLayer.current = L.layerGroup().addTo(map);
    vehiclesLayer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const onResize = () => safeInvalidateMapSize(map);
    window.addEventListener('resize', onResize);
    const timer = window.setTimeout(onResize, 150);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      fittedOnce.current = false;
    };
  }, [container]);

  // Korxona belgisi.
  useEffect(() => {
    const layer = workshopLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!workshop) return;
    const label = document.createElement('span');
    label.textContent = data?.company.name || t('customers.map.workshop');
    L.marker([workshop.lat, workshop.lng], { icon: workshopIcon(), keyboard: false })
      .bindTooltip(label, { direction: 'bottom', offset: [0, 16] })
      .addTo(layer);
  }, [workshop, data?.company.name, container, t]);

  // Haydovchilar — bugungi oxirgi joyi bor hamma; tanlangani ustda.
  useLayoutEffect(() => {
    const layer = driversLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const d of drivers) {
      if (!d.last) continue;
      const isSelected = d.id === selectedId;
      L.marker([d.last.lat, d.last.lng], {
        icon: driverIcon(d, driverMapState(d, now), isSelected),
        keyboard: false,
        zIndexOffset: isSelected ? 2000 : d.onRoad ? 1000 : 0,
      })
        .on('click', () => setSelectedId(d.id))
        .addTo(layer);
    }
  }, [drivers, selectedId, now, container]);

  // Mashinalar — tracker 24 soat yuboradi, oxirgi joyi bor hammasi.
  useLayoutEffect(() => {
    const layer = vehiclesLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const v of vehicles) {
      // Tracker jim bo'lsa — haydovchi telefonidagi zaxira nuqtada (`vehiclePosition`).
      const pos = vehiclePosition(v);
      if (!pos) continue;
      const isSelected = v.id === selectedVehicleId;
      const state = vehicleMapState(v.last, now);
      L.marker([pos.lat, pos.lng], {
        icon: vehicleIcon(v, state, isSelected, pos.viaPhone ? t('vehicles.viaPhoneShort') : undefined),
        keyboard: false,
        zIndexOffset: isSelected ? 2000 : state === 'moving' ? 1000 : 0,
      })
        .on('click', () => setSelection({ kind: 'vehicle', id: v.id }))
        .addTo(layer);
    }
  }, [vehicles, selectedVehicleId, now, container, t]);

  // Tanlangan haydovchi yoki mashina: bugungi yo'li va boradigan mijozlari.
  useEffect(() => {
    const layer = routeLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!focus) return;
    const path = (history.data?.points ?? []).map((p) => [p.lat, p.lng] as LatLng);
    if (path.length > 1) {
      L.polyline(path, { color: ROUTE_COLOR, weight: 4, opacity: 0.85 }).addTo(layer);
    }
    for (const o of focus.orders) {
      if (o.customerLat == null || o.customerLng == null) continue;
      L.marker([o.customerLat, o.customerLng], {
        icon: destinationIcon(o.orderNumber),
        keyboard: false,
      }).addTo(layer);
      if (focus.from) {
        L.polyline(
          [
            [focus.from.lat, focus.from.lng],
            [o.customerLat, o.customerLng],
          ],
          { color: '#0284c7', weight: 2, dashArray: '6 6', opacity: 0.8 },
        ).addTo(layer);
      }
    }
    // `focus` har renderda yangi obyekt — kalit sifatida tanlov va ma'lumot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selectedVehicle, driverById, history.data, container]);

  const fitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const all: LatLng[] = drivers.filter((d) => d.last).map((d) => [d.last!.lat, d.last!.lng]);
    for (const v of vehicles) {
      const pos = vehiclePosition(v);
      if (pos) all.push([pos.lat, pos.lng]);
    }
    // Sex faqat boshqa hech narsa bo'lmasa: u boshqa shaharda bo'lsa xarita
    // butun mamlakatga sig'ib, mashinalar nuqtaga aylanardi.
    if (all.length === 0 && workshop) all.push([workshop.lat, workshop.lng]);
    if (all.length === 0) return;
    if (all.length === 1) map.setView(all[0], 14);
    else map.fitBounds(L.latLngBounds(all), { padding: [48, 48], maxZoom: 15 });
  }, [drivers, vehicles, workshop]);

  // Birinchi ma'lumotda hammasini sig'diramiz; keyingi yangilanishlar
  // xaritani SILJITMAYDI — odam yaqinlashtirib qarab turgan bo'lishi mumkin.
  useEffect(() => {
    if (fittedOnce.current || !data || !mapRef.current) return;
    fittedOnce.current = true;
    fitAll();
  }, [data, fitAll, container]);

  // Tanlanganda haydovchi va u boradigan mijozlar BIRGA ko'rinsin —
  // faqat haydovchiga yaqinlashilsa mijoz ekrandan chiqib ketardi.
  const focusDriver = (d: LiveDriver) => {
    setSelectedId(d.id);
    fitTo(d.orders, d.last);
  };
  const focusVehicle = (v: Vehicle) => {
    setSelection({ kind: 'vehicle', id: v.id });
    fitTo(v.driver ? (driverById.get(v.driver.id)?.orders ?? []) : [], vehiclePosition(v));
  };
  const fitTo = (orders: LiveDriver['orders'], last: { lat: number; lng: number } | null) => {
    const map = mapRef.current;
    if (!map) return;
    const pts: LatLng[] = orders
      .filter((o) => o.customerLat != null && o.customerLng != null)
      .map((o) => [o.customerLat!, o.customerLng!]);
    if (last) pts.push([last.lat, last.lng]);
    if (pts.length === 1) map.setView(pts[0], Math.max(map.getZoom(), 15));
    else if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 16 });
  };

  useEffect(() => {
    const timer = window.setTimeout(() => safeInvalidateMapSize(mapRef.current), 60);
    if (!expanded) return () => window.clearTimeout(timer);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [expanded]);

  const onRoad = drivers.filter((d) => d.onRoad).length;
  const noSignal = drivers.filter((d) => {
    const s = driverMapState(d, now);
    return s === 'noSignal' || s === 'stale';
  }).length;

  return (
    <div className="space-y-3">
      <Card
        className={cn(
          'overflow-hidden p-0',
          expanded && 'fixed inset-0 z-[60] flex flex-col gap-0 rounded-none border-0',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm font-medium">
              {isLoading
                ? t('common.loading')
                : drivers.length === 0 && vehicles.length === 0
                  ? t('driverTracking.noDrivers')
                  : vehicles.length > 0
                    ? t('vehicles.summary', {
                        moving: vehicles.filter((v) => vehicleMapState(v.last, now) === 'moving').length,
                        total: vehicles.length,
                      })
                    : t('driverTracking.summary', { onRoad, total: drivers.length })}
            </p>
            <Button type="button" size="sm" variant="outline" className="h-7" asChild>
              <Link to="/vehicles">
                <Car className="size-3.5" />
                {t('vehicles.manage')}
              </Link>
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {(['live', 'stale', 'idle'] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={`size-2.5 rounded-full ${STATE_BG[s]}`} />
                {t(`driverTracking.legend.${s}`)}
              </span>
            ))}
          </div>
        </div>

        <div className={cn('grid lg:grid-cols-[1fr_320px]', expanded && 'min-h-0 flex-1')}>
          {/* `isolate` — Leaflet va tugmalarning z-index'i shu yerda qolsin, oyna ustiga chiqmasin. */}
          <div className={cn('relative isolate', expanded ? 'min-h-[50vh]' : 'h-[60vh] min-h-[380px]')}>
            {/* Sinf O'ZGARMAS — Leaflet o'z sinflarini qo'shadi (mijozlar xaritasidagi xato). */}
            <div ref={setContainer} className="absolute inset-0 z-0" />
            <div className="absolute right-3 top-3 z-[500] flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="bg-card text-foreground shadow-md hover:bg-muted"
                onClick={fitAll}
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
          </div>

          <ul
            className={cn(
              'divide-y divide-border/50 overflow-y-auto border-t border-border/50 lg:border-l lg:border-t-0',
              expanded ? 'max-h-[40vh] lg:max-h-none' : 'lg:max-h-[60vh]',
            )}
          >
            {vehicles.map((v) => (
              <VehicleRow
                key={v.id}
                vehicle={v}
                orders={v.driver ? (driverById.get(v.driver.id)?.orders ?? []) : []}
                now={now}
                selected={v.id === selectedVehicleId}
                distanceKm={v.id === selectedVehicleId ? vehicleHistory.data?.distanceKm ?? null : null}
                onSelect={() => focusVehicle(v)}
              />
            ))}
            {drivers.map((d) => (
              <DriverRow
                key={d.id}
                driver={d}
                now={now}
                selected={d.id === selectedId}
                distanceKm={d.id === selectedId ? driverHistory.data?.distanceKm ?? null : null}
                onSelect={() => focusDriver(d)}
              />
            ))}
          </ul>
        </div>
      </Card>

      {!expanded && (noSignal > 0 || drivers.length > 0 || vehicles.length > 0) ? (
        <InfoCallout tone="info">
          {noSignal > 0
            ? t('driverTracking.noSignalHint')
            : vehicles.length > 0
              ? t('vehicles.privacyHint')
              : t('driverTracking.privacyHint')}
        </InfoCallout>
      ) : null}
    </div>
  );
}

function DriverRow({
  driver,
  now,
  selected,
  distanceKm,
  onSelect,
}: {
  driver: LiveDriver;
  now: number;
  selected: boolean;
  distanceKm: number | null;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const state = driverMapState(driver, now);
  const ago = driver.last ? minutesSince(driver.last.recordedAt, now) : null;
  const status =
    state === 'live'
      ? t('driverTracking.state.live', { count: ago ?? 0 })
      : state === 'stale'
        ? t('driverTracking.state.stale', { count: ago ?? 0 })
        : state === 'noSignal'
          ? t('driverTracking.state.noSignal')
          : t('driverTracking.state.idle');

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === 'Enter' ? onSelect() : undefined)}
        className={cn(
          'flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50',
          selected && 'bg-primary/5',
        )}
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white',
            STATE_BG[state],
            state === 'idle' && 'opacity-70',
          )}
        >
          {initials(driver.fullName)}
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold">{driver.fullName}</span>
            <a
              href={`tel:${driver.phone}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={t('common.actions.call')}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Phone className="size-3.5" />
            </a>
          </span>
          <span
            className={cn(
              'block text-xs',
              state === 'stale' || state === 'noSignal' ? 'text-amber-600' : 'text-muted-foreground',
            )}
          >
            {status}
          </span>
          {driver.orders.map((o) => (
            <Link
              key={o.id}
              to={`/orders/${o.id}`}
              onClick={(e) => e.stopPropagation()}
              className="block truncate text-xs text-foreground/80 hover:underline"
            >
              #{o.orderNumber} · {t(`driverTracking.phase.${o.phase}`)}
              {o.customerName ? ` · ${o.customerName}` : ''}
            </Link>
          ))}
          {selected && distanceKm != null && distanceKm > 0 ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Route className="size-3.5" />
              {t('driverTracking.todayDistance', { km: String(distanceKm).replace('.', ',') })}
            </span>
          ) : null}
        </span>
      </div>
    </li>
  );
}

function VehicleRow({
  vehicle,
  orders,
  now,
  selected,
  distanceKm,
  onSelect,
}: {
  vehicle: Vehicle;
  orders: LiveDriver['orders'];
  now: number;
  selected: boolean;
  distanceKm: number | null;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const { state, text: status, attention } = vehicleStatus(t, vehicle, now);

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === 'Enter' ? onSelect() : undefined)}
        className={cn(
          'flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50',
          selected && 'bg-primary/5',
        )}
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg text-white',
            VEHICLE_BG[state],
          )}
        >
          <Car className="size-4" />
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-semibold">
                {vehicle.name}
              </span>
              <PlateNumber value={vehicle.plateNumber} />
            </span>
            {vehicle.driver ? (
              <a
                href={`tel:${vehicle.driver.phone}`}
                onClick={(e) => e.stopPropagation()}
                aria-label={t('common.actions.call')}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Phone className="size-3.5" />
              </a>
            ) : null}
          </span>
          {vehicle.driver ? (
            <span className="block truncate text-xs text-foreground/80">{vehicle.driver.fullName}</span>
          ) : null}
          <span
            className={cn(
              'block text-xs',
              attention ? 'text-amber-600' : 'text-muted-foreground',
            )}
          >
            {status}
          </span>
          {orders.map((o) => (
            <Link
              key={o.id}
              to={`/orders/${o.id}`}
              onClick={(e) => e.stopPropagation()}
              className="block truncate text-xs text-foreground/80 hover:underline"
            >
              #{o.orderNumber} · {t(`driverTracking.phase.${o.phase}`)}
              {o.customerName ? ` · ${o.customerName}` : ''}
            </Link>
          ))}
          {selected && distanceKm != null && distanceKm > 0 ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Route className="size-3.5" />
              {t('driverTracking.todayDistance', { km: String(distanceKm).replace('.', ',') })}
            </span>
          ) : null}
        </span>
      </div>
    </li>
  );
}
