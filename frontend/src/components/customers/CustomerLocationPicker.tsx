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
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useTranslation } from '@/i18n';
import {
  buildMapLink,
  configureLeafletIcons,
  formatCoordinates,
  geocodeAddress,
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
}: CustomerLocationPickerProps<T>) {
  const { t } = useTranslation();
  const form = useFormContext<T>();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const hadCoordsRef = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);

  const lat = useWatch({ control: form.control, name: latName }) as number | null | undefined;
  const lng = useWatch({ control: form.control, name: lngName }) as number | null | undefined;
  const address = useWatch({ control: form.control, name: addressName }) as string | undefined;
  const coords = toCoords(lat, lng);
  const [mapExpanded, setMapExpanded] = useState(() => !collapsible || !!coords);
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
        void applyCoordsRef.current?.([position.lat, position.lng], {
          moveMap: false,
          fillAddressIfEmpty: true,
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
      options?: { moveMap?: boolean; fillAddressIfEmpty?: boolean; popupLabel?: string | null },
    ) => Promise<void>
  >(undefined);

  useLayoutEffect(() => {
    applyCoordsRef.current = async (coords, options = {}) => {
      const { moveMap = true, fillAddressIfEmpty = false, popupLabel = null } = options;

      placeMarker(coords, moveMap, popupLabel);
      setLocation(coords);
      setLoadError(null);

      try {
        const result = await reverseGeocode(coords[0], coords[1]);
        setResolvedAddress(result?.displayName ?? null);
        updateMarkerPopup(coords, result?.displayName ?? popupLabel);

        if (result && fillAddressIfEmpty) {
          const currentAddress = String(form.getValues(addressName) ?? '').trim();
          if (!currentAddress) {
            form.setValue(addressName, result.displayName as PathValue<T, Path<T>>, {
              shouldDirty: true,
            });
          }
        }
      } catch {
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
          fillAddressIfEmpty: true,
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

  useEffect(() => {
    const coords = toCoords(lat, lng);
    if (!coords || !mapRef.current || !markerRef.current) return;
    markerRef.current.setLatLng(coords);
  }, [lat, lng]);

  const handleFindByAddress = async () => {
    const query = address?.trim();
    if (!query) return;

    setIsSearching(true);
    try {
      const result = await geocodeAddress(query);
      if (!result) {
        setLoadError(t('customers.location.notFound'));
        return;
      }

      const coords: MapCoordinates = [result.lat, result.lng];
      setResolvedAddress(result.displayName);
      await applyCoordsRef.current?.(coords, {
        popupLabel: result.displayName,
      });
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t('customers.location.loadError'));
    } finally {
      setIsSearching(false);
    }
  };

  const handleCurrentLocation = async () => {
    setIsLocating(true);
    setLoadError(null);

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
        fillAddressIfEmpty: true,
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'unavailable';
      if (['unsupported', 'denied', 'unavailable', 'timeout'].includes(code)) {
        setLoadError(t(geolocationErrorKey(code as GeolocationErrorCode)));
      } else {
        setLoadError(t('customers.location.loadError'));
      }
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
    setLoadError(null);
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
      setLoadError(t('customers.location.fullscreenError'));
    }
  };

  return (
    <div className="space-y-3">
      {collapsible ? (
        <label className="flex cursor-pointer items-center gap-3 select-none">
          <Checkbox
            checked={mapExpanded}
            onChange={(event) => handleToggleMap(event.target.checked)}
          />
          <span className="text-sm font-medium">{t('customers.location.pickOnMap')}</span>
        </label>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">{t('customers.location.title')}</p>
          {coords ? (
            <Button type="button" variant="link" size="sm" className="h-auto px-0" asChild>
              <a href={buildMapLink(coords[0], coords[1])} target="_blank" rel="noreferrer">
                {t('customers.location.openInMaps')}
              </a>
            </Button>
          ) : null}
        </div>
      )}

      {mapActive ? (
        <>
      <p className="text-xs text-muted-foreground">{t('customers.location.hint')}</p>

      {loadError ? (
        <Alert variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}

      <div
        ref={wrapperRef}
        className="customer-map-wrapper relative overflow-hidden rounded-lg border bg-muted/20"
      >
        <div
          ref={containerRef}
          className="customer-map-container z-0 h-72 w-full min-h-0 [&_.leaflet-container]:h-full [&_.leaflet-container]:w-full"
        />
        {isFullscreen ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex items-start justify-between gap-3 p-3">
            <div className="pointer-events-auto rounded-md bg-background/90 px-2 py-1 text-xs shadow-sm">
              {t('customers.location.fullscreenHint')}
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="pointer-events-auto shadow-sm"
              onClick={toggleFullscreen}
            >
              <Minimize2 className="size-4" />
              {t('customers.location.exitFullscreen')}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!address?.trim() || isSearching}
          onClick={handleFindByAddress}
        >
          <Search className="size-4" />
          {isSearching ? t('common.loading') : t('customers.location.findByAddress')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isLocating}
          onClick={handleCurrentLocation}
        >
          <LocateFixed className="size-4" />
          {isLocating ? t('customers.location.locating') : t('customers.location.currentLocation')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!coords}
          onClick={handleCenterOnPoint}
        >
          <Crosshair className="size-4" />
          {t('customers.location.centerOnPoint')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!coords}
          onClick={handleClear}
        >
          <Trash2 className="size-4" />
          {t('customers.location.clear')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={toggleFullscreen}>
          {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          {isFullscreen
            ? t('customers.location.exitFullscreen')
            : t('customers.location.fullscreen')}
        </Button>
      </div>

      {coords ? (
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            {t('customers.location.coords', {
              lat: coords[0].toFixed(6),
              lng: coords[1].toFixed(6),
            })}
          </p>
          {resolvedAddress ? (
            <p className="text-xs text-muted-foreground">
              {t('customers.location.resolvedAddress', { address: resolvedAddress })}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t('customers.location.empty')}</p>
      )}
        </>
      ) : null}
    </div>
  );
}
