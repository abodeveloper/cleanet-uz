import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search, Trash2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  geocodeAddress,
  getBrowserGeolocation,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
} from '@/lib/map-utils';

export interface WorkshopLocation {
  lat: number;
  lng: number;
  radius: number;
}

const RADIUS_MIN = 30;
const RADIUS_MAX = 1000;
const RADIUS_PRESETS = [50, 100, 150, 300, 500];
const DEFAULT_RADIUS = 150;
/** Doira rangi — brend yashili (Leaflet CSS o'zgaruvchisini o'qimaydi). */
const ZONE_COLOR = '#10b981';

/** Nuqta belgisi: standart Leaflet pin o'rniga doira markazidagi nuqta. */
const pinIcon = L.divIcon({
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  html: '<span class="flex size-7 items-center justify-center rounded-full bg-white shadow-lg ring-2 ring-emerald-500"><span class="size-3 rounded-full bg-emerald-500"></span></span>',
});

/**
 * Sex joyini XARITADA belgilash: nuqta bosiladi yoki suriladi, atrofidagi
 * doira — telefonda belgilaganda xodim bo'lishi kerak bo'lgan hudud.
 *
 * Kenglik/uzunlik raqamlari ATAYLAB kiritilmaydi: rahbar ularni bilmaydi
 * va bilishi shart emas — u o'z binosini xaritadan taniydi. Doira jonli
 * chiziladi, shuning uchun «150 metr» qancha joyni qamrashi ko'rinib turadi.
 *
 * `zone={false}` — faqat NUQTA (korxona sozlamasidagi «Mijozlar uchun aloqa»):
 * u yerda davomat doirasi ma'nosiz, radius esa saqlashda tegilmaydi.
 *
 * `pointLocked` — nuqta boshqa joyda boshqariladi (mashinalar «Sex» hududi
 * markazi — korxona sex nuqtasi): xaritada ko'rinadi, lekin bosib/surib
 * ko'chirilmaydi, qidiruv va «o'chirish» yo'q — faqat radius.
 */
export function WorkshopLocationPicker({
  value,
  onChange,
  zone = true,
  emptyText,
  pointLocked = false,
  radiusHint,
}: {
  value: WorkshopLocation | null;
  onChange: (next: WorkshopLocation | null) => void;
  /** Davomat doirasi va radius tanlovi ko'rsatilsinmi. */
  zone?: boolean;
  /** Joy belgilanmaganda pastdagi izoh (standart — davomat matni). */
  emptyText?: string;
  /** Nuqta tashqaridan boshqariladi — bu yerda faqat radius. */
  pointLocked?: boolean;
  /** Radius ostidagi izoh (standart — davomat matni). */
  radiusHint?: string;
}) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  // Xarita hodisalari bir marta ulanadi — eng yangi qiymat ref orqali.
  const latest = useRef({ value, onChange, pointLocked });
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<'search' | 'locate' | null>(null);

  useEffect(() => {
    latest.current = { value, onChange, pointLocked };
  });

  const address = useQuery({
    queryKey: ['geocode', 'reverse', value?.lat, value?.lng],
    queryFn: () => reverseGeocode(value!.lat, value!.lng),
    enabled: Boolean(value),
    staleTime: Infinity,
    retry: false,
  });

  const moveTo = (lat: number, lng: number) => {
    const current = latest.current;
    if (current.pointLocked) return;
    current.onChange({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      radius: current.value?.radius ?? DEFAULT_RADIUS,
    });
  };

  // Xarita bir marta yaratiladi.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const start = latest.current.value;
    const map = L.map(container, { scrollWheelZoom: false, zoomControl: true }).setView(
      start ? [start.lat, start.lng] : getDefaultMapCenter(),
      start ? 16 : 12,
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    L.control.scale({ imperial: false, metric: true }).addTo(map);
    map.on('click', (e) => moveTo(e.latlng.lat, e.latlng.lng));
    // Sahifani aylantirganda xarita «ushlab qolmasin» — bosilgach yoqiladi.
    map.on('focus', () => map.scrollWheelZoom.enable());
    map.on('blur', () => map.scrollWheelZoom.disable());
    mapRef.current = map;

    const timer = window.setTimeout(() => safeInvalidateMapSize(map), 200);
    const onResize = () => safeInvalidateMapSize(map);
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  // Qiymat → nuqta va doira.
  const lat = value?.lat;
  const lng = value?.lng;
  const radius = value?.radius;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === undefined || lng === undefined || radius === undefined) {
      markerRef.current?.remove();
      circleRef.current?.remove();
      markerRef.current = null;
      circleRef.current = null;
      return;
    }
    const point: L.LatLngTuple = [lat, lng];
    if (!markerRef.current) {
      const marker = L.marker(point, { draggable: !latest.current.pointLocked, icon: pinIcon }).addTo(map);
      marker.on('drag', () => circleRef.current?.setLatLng(marker.getLatLng()));
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        moveTo(p.lat, p.lng);
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(point);
    }
    if (!zone) {
      map.setView(point, Math.max(map.getZoom(), 16));
      return;
    }
    if (!circleRef.current) {
      circleRef.current = L.circle(point, {
        radius,
        color: ZONE_COLOR,
        weight: 2,
        fillColor: ZONE_COLOR,
        fillOpacity: 0.15,
        interactive: false,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(point).setRadius(radius);
    }
    // Doira to'liq ko'rinsin — radius o'zgarganda masshtab ham moslashadi.
    map.fitBounds(circleRef.current.getBounds(), { padding: [48, 48], maxZoom: 18 });
  }, [lat, lng, radius, zone]);

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    setBusy('search');
    try {
      const found = await geocodeAddress(q);
      if (found) moveTo(found.lat, found.lng);
      else appToast.error(t('attendance.settings.map.notFound'));
    } catch {
      appToast.error(t('attendance.settings.map.notFound'));
    } finally {
      setBusy(null);
    }
  };

  const locate = async () => {
    setBusy('locate');
    try {
      const [myLat, myLng] = await getBrowserGeolocation({ maximumAge: 0 });
      moveTo(myLat, myLng);
    } catch {
      appToast.error(t('attendance.settings.locateFailed'));
    } finally {
      setBusy(null);
    }
  };

  const setRadius = (next: number) => value && onChange({ ...value, radius: next });

  return (
    <div className="space-y-3">
      {!pointLocked ? (
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void search();
              }
            }}
            placeholder={t('attendance.settings.map.searchPlaceholder')}
            className="pl-9"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null || !query.trim()}
          onClick={() => void search()}
        >
          {t('attendance.settings.map.search')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void locate()}
        >
          <LocateFixed className="size-4" />
          {t('attendance.settings.locate')}
        </Button>
      </div>
      ) : null}

      <div className="relative overflow-hidden rounded-2xl bg-muted">
        {/* `isolate`: Leaflet qatlamlari (z-index 400+) sahifa oynalari ustiga chiqmasin. */}
        <div ref={containerRef} className="isolate h-80 w-full sm:h-96" />
        {!value && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
            <p className="flex items-center gap-2 rounded-full bg-background/95 px-4 py-2 text-sm font-medium shadow-md">
              <MapPin className="size-4 text-primary" />
              {t('attendance.settings.map.hint')}
            </p>
          </div>
        )}
      </div>

      {value ? (
        <div className="space-y-3 rounded-2xl bg-muted/40 p-4">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {address.data?.displayName ??
                  (address.isLoading
                    ? t('attendance.settings.map.addressLoading')
                    : t('attendance.settings.map.addressUnknown'))}
              </p>
              {!pointLocked ? (
                <p className="text-xs text-muted-foreground">
                  {t('attendance.settings.map.dragHint')}
                </p>
              ) : null}
            </div>
            {!pointLocked ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('attendance.settings.clearLocation')}
              title={t('attendance.settings.clearLocation')}
              onClick={() => onChange(null)}
            >
              <Trash2 className="size-4" />
            </Button>
            ) : null}
          </div>

          {zone ? (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold">
                {t('attendance.settings.map.radius', { meters: value.radius })}
              </p>
              <p className="text-xs text-muted-foreground">
                {radiusHint ?? t('attendance.settings.map.radiusHint')}
              </p>
            </div>
            <input
              type="range"
              min={RADIUS_MIN}
              max={RADIUS_MAX}
              step={10}
              value={Math.min(value.radius, RADIUS_MAX)}
              onChange={(e) => setRadius(Number(e.target.value))}
              aria-label={t('attendance.settings.radius')}
              className="w-full accent-primary"
            />
            <div className="flex flex-wrap gap-1.5">
              {RADIUS_PRESETS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadius(r)}
                  className={cn(
                    'h-8 rounded-lg px-3 text-xs font-medium transition',
                    value.radius === r
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t('attendance.settings.map.meters', { meters: r })}
                </button>
              ))}
            </div>
          </div>
          ) : null}
        </div>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {emptyText ?? t('attendance.settings.noLocation')}
        </p>
      )}
    </div>
  );
}
