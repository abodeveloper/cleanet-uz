import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { FieldValues, Path, PathValue } from 'react-hook-form';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useTranslation } from '@/i18n';
import {
  buildMapLink,
  configureLeafletIcons,
  formatCoordinates,
  formatGeocodeHit,
  getBrowserGeolocation,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
  type GeolocationErrorCode,
  type MapCoordinates,
} from '@/lib/map-utils';

configureLeafletIcons(L);

type CustomerLocationPickerProps<T extends FieldValues> = {
  latName?: Path<T>;
  lngName?: Path<T>;
  addressName?: Path<T>;
  /** Ko'p hollarda joylashuv kiritilmaydi — xarita faqat belgilanganda ochiladi. */
  collapsible?: boolean;
  /**
   * Collapsible bo‘lsa ham xaritani ochiq boshlash (masalan: manzil bor,
   * lekin koordinata yo‘q — operatorni belgilashga undash).
   */
  defaultExpanded?: boolean;
};

function toCoords(lat?: number | null, lng?: number | null): MapCoordinates | null {
  if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return [lat, lng];
}

function geolocationErrorKey(code: GeolocationErrorCode): string {
  return `customers.location.geolocation${code.charAt(0).toUpperCase()}${code.slice(1)}`;
}

export function CustomerLocationPicker<T extends FieldValues>({
  latName = 'locationLat' as Path<T>,
  lngName = 'locationLng' as Path<T>,
  addressName = 'address' as Path<T>,
  collapsible = false,
  defaultExpanded = false,
}: CustomerLocationPickerProps<T>) {
  const { t } = useTranslation();
  const form = useFormContext<T>();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const hadCoordsRef = useRef(false);
  /** GPS / to‘liq ekran — xarita o‘zi yuklangan bo‘lsa ham chiqishi mumkin. */
  const [actionError, setActionError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);

  const lat = useWatch({ control: form.control, name: latName }) as number | null | undefined;
  const lng = useWatch({ control: form.control, name: lngName }) as number | null | undefined;
  const coords = toCoords(lat, lng);
  const [mapExpanded, setMapExpanded] = useState(
    () => !collapsible || defaultExpanded || !!coords,
  );
  const mapActive = !collapsible || mapExpanded;

  const setLocation = useCallback(
    (coords: MapCoordinates | null, nextAddress?: string) => {
      form.setValue(
        latName,
        (coords ? coords[0] : undefined) as PathValue<T, Path<T>>,
        { shouldDirty: true },
      );
      form.setValue(
        lngName,
        (coords ? coords[1] : undefined) as PathValue<T, Path<T>>,
        { shouldDirty: true },
      );
      if (nextAddress != null && addressName) {
        form.setValue(addressName, nextAddress as PathValue<T, Path<T>>, { shouldDirty: true });
      }
    },
    [form, latName, lngName, addressName],
  );

  const updateMarkerPopup = useCallback(
    (coords: MapCoordinates, label?: string | null) => {
      const marker = markerRef.current;
      const map = mapRef.current;
      if (!marker || !map) return;

      const lines = [
        label?.trim() || null,
        formatCoordinates(coords[0], coords[1]),
      ].filter(Boolean);

      marker.bindPopup(lines.join('<br/>'));
      try {
        if (map.getContainer().clientWidth > 0) {
          marker.openPopup();
        }
      } catch {
        // Xarita hali o'lcham olmagan — popup keyin ochiladi.
      }
    },
    [],
  );

  const placeMarker = useCallback(
    (coords: MapCoordinates, moveMap = true, popupLabel?: string | null) => {
      const map = mapRef.current;
      if (!map) return;

      if (markerRef.current) {
        markerRef.current.remove();
      }

      const marker = L.marker(coords, { draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const position = marker.getLatLng();
        // Sudraganda ham manzil yangilanadi (Google/Yandex uslubi).
        void applyCoordsRef.current?.([position.lat, position.lng], {
          moveMap: false,
          syncAddress: true,
        });
      });

      markerRef.current = marker;
      updateMarkerPopup(coords, popupLabel);

      if (moveMap) {
        map.setView(coords, Math.max(map.getZoom(), 16));
      }
    },
    [updateMarkerPopup],
  );

  const applyCoordsRef = useRef<
    (
      coords: MapCoordinates,
      options?: {
        moveMap?: boolean;
        /** Xarita/GPS dan — manzil maydoniga teskari geokod yoziladi. */
        syncAddress?: boolean;
        popupLabel?: string | null;
      },
    ) => Promise<void>
  >(undefined);

  useLayoutEffect(() => {
    applyCoordsRef.current = async (coords, options = {}) => {
      const { moveMap = true, syncAddress = false, popupLabel = null } = options;

      placeMarker(coords, moveMap, popupLabel);
      setLocation(coords);
      setActionError(null);

      try {
        const result = await reverseGeocode(coords[0], coords[1]);
        const label = result
          ? formatGeocodeHit(result.displayName).shortAddress
          : null;
        setResolvedAddress(label);
        updateMarkerPopup(coords, label ?? popupLabel);

        // Ideal: xaritadan belgilansa «Manzil» maydoni ham to‘ldiriladi.
        if (syncAddress && label) {
          form.setValue(addressName, label as PathValue<T, Path<T>>, {
            shouldDirty: true,
            shouldValidate: true,
          });
        }
      } catch {
        // Nuqta qoladi; manzil matni keyin qo‘lda yozilishi mumkin.
        setResolvedAddress(null);
      }
    };
  }, [addressName, form, placeMarker, setLocation, updateMarkerPopup]);

  useEffect(() => {
    if (!collapsible) return;
    const hasCoords = !!coords;
    if (hasCoords && !hadCoordsRef.current) {
      setMapExpanded(true);
    }
    hadCoordsRef.current = hasCoords;
  }, [collapsible, coords]);

  useEffect(() => {
    if (!mapActive) return;

    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let initTimeoutId = 0;
    let invalidateTimeoutId = 0;

    const initMap = () => {
      if (disposed || mapRef.current || !container.isConnected) return;
      if (container.clientWidth === 0 || container.clientHeight === 0) return;

      const initial = coords ?? getDefaultMapCenter();
      const map = L.map(container, {
        scrollWheelZoom: true,
        zoomControl: true,
      }).setView(initial, coords ? 16 : 12);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      L.control.scale({ imperial: false, metric: true }).addTo(map);

      map.on('click', (event) => {
        void applyCoordsRef.current?.([event.latlng.lat, event.latlng.lng], {
          syncAddress: true,
        });
      });

      mapRef.current = map;

      if (coords) {
        placeMarker(coords, false);
      }

      invalidateTimeoutId = window.setTimeout(() => {
        if (!disposed) safeInvalidateMapSize(map);
      }, 200);
    };

    // Dialog animatsiyasi tugagach yaratamiz — setState'siz, faqat bir martalik init.
    initTimeoutId = window.setTimeout(initMap, 300);

    const onWindowResize = () => safeInvalidateMapSize(mapRef.current);
    window.addEventListener('resize', onWindowResize);

    return () => {
      disposed = true;
      window.clearTimeout(initTimeoutId);
      window.clearTimeout(invalidateTimeoutId);
      window.removeEventListener('resize', onWindowResize);
      accuracyCircleRef.current?.remove();
      accuracyCircleRef.current = null;
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapActive]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === wrapperRef.current);
      safeInvalidateMapSize(mapRef.current);
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  // Autocomplete / tashqi forma: nuqta qo‘yilsa marker, o‘chirilsa tozalanadi.
  useEffect(() => {
    const next = toCoords(lat, lng);
    if (!mapRef.current) return;
    if (!next) {
      markerRef.current?.remove();
      markerRef.current = null;
      setResolvedAddress(null);
      return;
    }
    // Manzil tanlanganda eski GPS xatosi qolib ketmasin.
    setActionError(null);
    if (markerRef.current) {
      markerRef.current.setLatLng(next);
      mapRef.current.setView(next, Math.max(mapRef.current.getZoom(), 16));
      return;
    }
    void applyCoordsRef.current?.(next, { moveMap: true });
  }, [lat, lng]);

  const handleCurrentLocation = async () => {
    setIsLocating(true);
    setActionError(null);

    try {
      const coords = await getBrowserGeolocation();
      accuracyCircleRef.current?.remove();

      const map = mapRef.current;
      if (map) {
        accuracyCircleRef.current = L.circle(coords, {
          radius: 35,
          color: '#2563eb',
          fillColor: '#3b82f6',
          fillOpacity: 0.15,
          weight: 2,
        }).addTo(map);
      }

      await applyCoordsRef.current?.(coords, {
        syncAddress: true,
      });
    } catch (error) {
      // Bu — GPS xatosi, xarita emas. «Xarita yuklanmadi» deb yolg‘on aytmaslik.
      const code = error instanceof Error ? error.message : 'unavailable';
      const known: GeolocationErrorCode[] = [
        'unsupported',
        'denied',
        'unavailable',
        'timeout',
      ];
      const safe = known.includes(code as GeolocationErrorCode)
        ? (code as GeolocationErrorCode)
        : 'unavailable';
      setActionError(t(geolocationErrorKey(safe)));
    } finally {
      setIsLocating(false);
    }
  };

  const handleCenterOnPoint = () => {
    const coords = toCoords(lat, lng);
    if (!coords || !mapRef.current) return;
    mapRef.current.setView(coords, 17, { animate: true });
    markerRef.current?.openPopup();
  };

  const handleClear = () => {
    markerRef.current?.remove();
    markerRef.current = null;
    accuracyCircleRef.current?.remove();
    accuracyCircleRef.current = null;
    setLocation(null);
    setResolvedAddress(null);
    setActionError(null);
    mapRef.current?.setView(getDefaultMapCenter(), 12);
  };

  const handleToggleMap = (checked: boolean) => {
    setMapExpanded(checked);
    if (!checked) {
      handleClear();
    }
  };

  const toggleFullscreen = async () => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    try {
      if (document.fullscreenElement === wrapper) {
        await document.exitFullscreen();
      } else {
        await wrapper.requestFullscreen();
      }
    } catch {
      setActionError(t('customers.location.fullscreenError'));
    }
  };

  return (
    <div className="space-y-2">
      {collapsible && !mapExpanded ? (
        <button
          type="button"
          onClick={() => setMapExpanded(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:border-border hover:bg-muted/50 hover:text-foreground"
        >
          <MapPin className="size-4 shrink-0" />
          {t('customers.location.pickOnMap')}
        </button>
      ) : null}

      {mapActive ? (
        <>
          {actionError ? (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          ) : null}

          <div
            ref={wrapperRef}
            className="customer-map-wrapper relative overflow-hidden rounded-xl border border-border/60 bg-muted/20 shadow-sm"
          >
            <div
              ref={containerRef}
              className="customer-map-container z-0 h-56 w-full min-h-0 [&_.leaflet-container]:h-full [&_.leaflet-container]:w-full [&_.leaflet-bottom.leaflet-right]:mb-1 [&_.leaflet-bottom.leaflet-right]:mr-1"
            />

            {/*
              Faqat O‘NG yuqori — chapda Leaflet +/- qoladi.
              Gorizontal qator: pastki atribyut/scale bilan to‘qnashmaydi.
            */}
            {/* Leaflet zoom (~1000) dan past — manzil takliflari ustiga chiqmasin */}
            <div className="pointer-events-none absolute right-2 top-2 z-[400] flex gap-1">
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="pointer-events-auto size-8 shadow-md"
                disabled={isLocating}
                title={t('customers.location.currentLocation')}
                onClick={handleCurrentLocation}
              >
                <LocateFixed className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="pointer-events-auto size-8 shadow-md"
                disabled={!coords}
                title={t('customers.location.centerOnPoint')}
                onClick={handleCenterOnPoint}
              >
                <Crosshair className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="pointer-events-auto size-8 shadow-md"
                disabled={!coords}
                title={t('customers.location.clear')}
                onClick={handleClear}
              >
                <Trash2 className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="pointer-events-auto size-8 shadow-md"
                title={
                  isFullscreen
                    ? t('customers.location.exitFullscreen')
                    : t('customers.location.fullscreen')
                }
                onClick={toggleFullscreen}
              >
                {isFullscreen ? (
                  <Minimize2 className="size-3.5" />
                ) : (
                  <Maximize2 className="size-3.5" />
                )}
              </Button>
            </div>

            {!coords ? (
              <div className="pointer-events-none absolute inset-x-10 bottom-8 z-[400] flex justify-center">
                <p className="rounded-lg bg-background/90 px-3 py-1.5 text-center text-xs text-muted-foreground shadow-sm backdrop-blur-sm">
                  {t('customers.location.mapTapHint')}
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-0.5">
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              {coords ? (
                <>
                  <MapPin className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate">
                    {resolvedAddress ??
                      t('customers.location.coords', {
                        lat: coords[0].toFixed(5),
                        lng: coords[1].toFixed(5),
                      })}
                  </span>
                </>
              ) : (
                <span>{t('customers.location.empty')}</span>
              )}
            </p>
            <div className="flex shrink-0 items-center gap-3">
              {collapsible ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  onClick={() => handleToggleMap(false)}
                >
                  {t('customers.location.hideMap')}
                </button>
              ) : null}
              {coords ? (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0 text-xs"
                  asChild
                >
                  <a
                    href={buildMapLink(coords[0], coords[1])}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('customers.location.openInMaps')}
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
