import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, CircleCheck, Home, Loader2, LocateFixed, Truck } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  configureLeafletIcons,
  getBrowserGeolocation,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
} from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import {
  customerAppApi,
  type CustomerAppRequestWhen,
} from '@/modules/customer-app';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { Card, CardTitle, Retry, haptic, useApp, useBackButton } from './shared';

configureLeafletIcons(L);

type Mode = 'workshop' | 'on_site';
type Point = { lat: number; lng: number };

const WHEN: CustomerAppRequestWhen[] = ['today', 'tomorrow', 'agree'];

/**
 * Buyurtma berish — botdagi savol-javobning BITTA ekrandagi shakli. Server
 * botdagi bilan AYNAN bir yo'ldan yozadi («Botdan so'rovlar»), xizmat nomi
 * va narxini o'zi oladi — bu yerdan faqat tanlov ketadi.
 *
 * Hamma qadam ixtiyoriy (botdagidek): operator baribir qo'ng'iroq qilib
 * aniqlaydi. Talab qilinsa mijoz o'ylamay biror narsa tanlab o'tardi.
 */
export function NewOrderScreen() {
  const { t, webApp, locale, go } = useApp();
  const qc = useQueryClient();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useCatalog();

  const [mode, setMode] = useState<Mode | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [point, setPoint] = useState<Point | null>(null);
  const [address, setAddress] = useState('');
  const [when, setWhen] = useState<CustomerAppRequestWhen>('agree');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  const both = data.workshop.length > 0 && data.onSite.length > 0;
  // Bitta tur bo'lsa savol berilmaydi — u o'zi tanlangan.
  const effectiveMode: Mode | null =
    mode ?? (both ? null : data.onSite.length && !data.workshop.length ? 'on_site' : 'workshop');
  const services = effectiveMode === 'on_site' ? data.onSite : data.workshop;
  const modeKey = effectiveMode ?? 'workshop';

  const toggle = (id: string) => {
    haptic(webApp, 'select');
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await customerAppApi.submitRequest({
        fulfillmentMode: effectiveMode,
        serviceIds: serviceIds.filter((id) => services.some((s) => s.id === id)),
        location: point,
        addressText: address.trim() || null,
        when,
        comment: comment.trim() || null,
      });
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: overviewKey(locale) });
      setSent(true);
    } catch (e) {
      haptic(webApp, 'error');
      const status = isAxiosError(e) ? e.response?.status : undefined;
      setError(
        status === 409
          ? t('customerApp.newOrder.errorPending')
          : status === 403
            ? t('customerApp.newOrder.errorDisabled')
            : t('customerApp.error'),
      );
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="mt-20 flex flex-col items-center gap-3 text-center">
        <CircleCheck className="size-14 text-primary" />
        <h1 className="text-xl font-bold">{t('customerApp.newOrder.sentTitle')}</h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          {t('customerApp.newOrder.sentText')}
        </p>
        <Button className="mt-2" onClick={() => go()}>
          {t('customerApp.newOrder.toHome')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-xl font-bold">{t('customerApp.newOrder.title')}</h1>

      {both ? (
        <Card>
          <CardTitle>{t('customerApp.newOrder.modeQ')}</CardTitle>
          <div className="grid grid-cols-2 gap-2">
            {(['workshop', 'on_site'] as const).map((m) => {
              const Icon = m === 'workshop' ? Truck : Home;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    haptic(webApp, 'select');
                    setMode(m);
                    setServiceIds([]);
                  }}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-xl border-2 p-3 text-left transition-colors',
                    effectiveMode === m ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  <Icon className={cn('size-5', effectiveMode === m ? 'text-primary' : 'text-muted-foreground')} />
                  <span className="text-sm font-semibold">
                    {t(`customerApp.newOrder.mode.${m}`)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(`customerApp.newOrder.modeHint.${m}`)}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      {effectiveMode && services.length ? (
        <Card className="p-0">
          <div className="px-4 pt-4">
            <CardTitle>{t('customerApp.newOrder.servicesQ')}</CardTitle>
          </div>
          <ul className="divide-y divide-border">
            {services.map((s) => {
              const on = serviceIds.includes(s.id);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => toggle(s.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/60"
                  >
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-md border-2',
                        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                      )}
                    >
                      {on ? <Check className="size-3.5" /> : null}
                    </span>
                    <span className="min-w-0 flex-1 font-medium">{s.name}</span>
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {s.price ?? t('customerApp.prices.byAgreement')}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {effectiveMode ? (
        <>
          <Card className="space-y-3">
            <CardTitle>{t(`customerApp.newOrder.placeQ.${modeKey}`)}</CardTitle>
            <MapPicker
              value={point}
              onChange={(p, found) => {
                setPoint(p);
                if (found && !address.trim()) setAddress(found);
              }}
            />
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value.slice(0, 300))}
              placeholder={t('customerApp.newOrder.addressPlaceholder')}
            />
          </Card>

          <Card>
            <CardTitle>{t(`customerApp.newOrder.whenQ.${modeKey}`)}</CardTitle>
            <div className="grid grid-cols-3 gap-2">
              {WHEN.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    haptic(webApp, 'select');
                    setWhen(w);
                  }}
                  className={cn(
                    'rounded-xl border-2 px-2 py-2.5 text-sm font-medium transition-colors',
                    when === w ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  {t(`customerApp.newOrder.when.${w}`)}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardTitle>{t('customerApp.newOrder.commentQ')}</CardTitle>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 500))}
              rows={3}
              placeholder={t('customerApp.newOrder.commentPlaceholder')}
            />
          </Card>
        </>
      ) : null}

      {/* Asosiy amal — pastda doim ko'rinadi. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur">
        <div className="mx-auto max-w-lg space-y-2">
          {error ? <p className="text-center text-sm text-destructive">{error}</p> : null}
          <Button
            size="lg"
            className="w-full"
            disabled={busy || !effectiveMode}
            onClick={() => void submit()}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('customerApp.newOrder.submit')}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {t('customerApp.newOrder.submitHint')}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Xaritada nuqta: bosilganda yoki «Joriy joyim» bilan. Manzil matni
 * nuqtadan taxmin qilinadi, lekin mijoz uni o'zgartira oladi (haydovchi
 * uchun «3-podyezd, 4-qavat» kabi aniqlik kerak).
 */
function MapPicker({
  value,
  onChange,
}: {
  value: Point | null;
  onChange: (p: Point, foundAddress: string | null) => void;
}) {
  const { t, webApp } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);

  const place = useCallback(async (p: Point, pan: boolean) => {
    const map = mapRef.current;
    if (!map) return;
    if (markerRef.current) markerRef.current.setLatLng([p.lat, p.lng]);
    else markerRef.current = L.marker([p.lat, p.lng]).addTo(map);
    if (pan) map.setView([p.lat, p.lng], 16);
    let found: string | null = null;
    try {
      found = (await reverseGeocode(p.lat, p.lng))?.displayName ?? null;
    } catch {
      found = null;
    }
    onChangeRef.current(p, found);
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const center = value ? [value.lat, value.lng] : getDefaultMapCenter();
    const map = L.map(ref.current, {
      center: center as L.LatLngExpression,
      zoom: value ? 16 : 12,
      attributionControl: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      haptic(webApp, 'tap');
      void place({ lat: e.latlng.lat, lng: e.latlng.lng }, false);
    });
    mapRef.current = map;
    if (value) markerRef.current = L.marker([value.lat, value.lng]).addTo(map);
    const id = window.setTimeout(() => safeInvalidateMapSize(map), 200);
    return () => {
      window.clearTimeout(id);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Xarita bir marta quriladi; keyingi nuqtalar `place` orqali.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locate = async () => {
    setLocating(true);
    setLocError(false);
    try {
      const [lat, lng] = await getBrowserGeolocation({ enableHighAccuracy: true, timeout: 10_000 });
      await place({ lat, lng }, true);
    } catch {
      setLocError(true);
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <div ref={ref} className="h-52 overflow-hidden rounded-xl bg-muted" />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="absolute bottom-2 right-2 z-[400] bg-card shadow"
          disabled={locating}
          onClick={() => void locate()}
        >
          {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
          {t('customerApp.newOrder.myLocation')}
        </Button>
      </div>
      <p className={cn('text-xs', locError ? 'text-destructive' : 'text-muted-foreground')}>
        {locError
          ? t('customerApp.newOrder.locationError')
          : value
            ? t('customerApp.newOrder.pointSet')
            : t('customerApp.newOrder.tapMap')}
      </p>
    </div>
  );
}
