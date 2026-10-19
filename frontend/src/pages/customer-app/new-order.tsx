import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, Home, Loader2, LocateFixed, Truck } from 'lucide-react';
import {
  configureLeafletIcons,
  getBrowserGeolocation,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
} from '@/lib/map-utils';
import { customerAppApi, type CustomerAppRequestWhen } from '@/modules/customer-app';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { Retry, haptic, useApp, useBackButton } from './shared';
import { Cell, IconTile, MainAction, ScreenSkeleton, Section, Segmented, TILE } from './ui';

configureLeafletIcons(L);

type Mode = 'workshop' | 'on_site';
type Point = { lat: number; lng: number };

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

  const both = Boolean(data && data.workshop.length > 0 && data.onSite.length > 0);
  // Bitta tur bo'lsa savol berilmaydi — u o'zi tanlangan.
  const effectiveMode: Mode | null = !data
    ? null
    : (mode ?? (both ? null : data.onSite.length && !data.workshop.length ? 'on_site' : 'workshop'));
  const services = !data ? [] : effectiveMode === 'on_site' ? data.onSite : data.workshop;
  const modeKey = effectiveMode ?? 'workshop';

  const submit = async () => {
    if (!effectiveMode) return;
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
      <>
        <div className="flex flex-col items-center px-8 pt-24 text-center">
          <span className="tg-pop flex size-24 items-center justify-center rounded-full bg-[#34c759] text-white">
            <Check className="size-12" strokeWidth={3} />
          </span>
          <h1 className="mt-6 text-[24px] font-semibold">{t('customerApp.newOrder.sentTitle')}</h1>
          <p className="mt-2 text-[16px] text-(--app-hint)">{t('customerApp.newOrder.sentText')}</p>
        </div>
        <MainAction webApp={webApp} text={t('customerApp.newOrder.toHome')} onClick={() => go()} />
      </>
    );
  }

  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toggle = (id: string) => {
    haptic(webApp, 'select');
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  return (
    <div className="space-y-6 pb-28">
      <h1 className="px-1 pt-2 text-[28px] font-bold leading-tight">
        {t('customerApp.newOrder.title')}
      </h1>

      {both ? (
        <Section header={t('customerApp.newOrder.modeQ')}>
          {(['workshop', 'on_site'] as const).map((m) => (
            <Cell
              key={m}
              onClick={() => {
                haptic(webApp, 'select');
                setMode(m);
                setServiceIds([]);
              }}
              before={
                <IconTile icon={m === 'workshop' ? Truck : Home} color={m === 'workshop' ? TILE.blue : TILE.purple} />
              }
              title={t(`customerApp.newOrder.mode.${m}`)}
              subtitle={t(`customerApp.newOrder.modeHint.${m}`)}
              after={effectiveMode === m ? <Check className="size-5 text-(--app-accent)" strokeWidth={2.6} /> : null}
            />
          ))}
        </Section>
      ) : null}

      {effectiveMode && services.length ? (
        <Section header={t('customerApp.newOrder.servicesQ')} footer={t('customerApp.prices.note')}>
          {services.map((s) => {
            const on = serviceIds.includes(s.id);
            return (
              <Cell
                key={s.id}
                onClick={() => toggle(s.id)}
                before={
                  <span
                    className="flex size-5.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                    style={
                      on
                        ? { background: 'var(--app-button)', borderColor: 'var(--app-button)', color: 'var(--app-button-text)' }
                        : { borderColor: 'color-mix(in srgb, var(--app-hint) 60%, transparent)' }
                    }
                  >
                    {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                }
                title={s.name}
                after={
                  <span className="text-[15px] tabular-nums">
                    {s.price ?? t('customerApp.prices.byAgreement')}
                  </span>
                }
              />
            );
          })}
        </Section>
      ) : null}

      {effectiveMode ? (
        <>
          <Section header={t(`customerApp.newOrder.placeQ.${modeKey}`)}>
            <MapPicker
              value={point}
              onChange={(p, found) => {
                setPoint(p);
                if (found && !address.trim()) setAddress(found);
              }}
            />
            <div className="tg-cell px-4 py-3" style={{ ['--tg-inset' as string]: '16px' }}>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value.slice(0, 300))}
                placeholder={t('customerApp.newOrder.addressPlaceholder')}
                className="w-full bg-transparent text-[17px] outline-none placeholder:text-(--app-hint)"
              />
            </div>
          </Section>

          <Section header={t(`customerApp.newOrder.whenQ.${modeKey}`)}>
            <div className="p-2">
              <Segmented
                value={when}
                onChange={(w) => {
                  haptic(webApp, 'select');
                  setWhen(w);
                }}
                options={(['today', 'tomorrow', 'agree'] as const).map((w) => ({
                  value: w,
                  label: t(`customerApp.newOrder.when.${w}`),
                }))}
              />
            </div>
          </Section>

          <Section header={t('customerApp.newOrder.commentQ')} footer={t('customerApp.newOrder.submitHint')}>
            <div className="px-4 py-3">
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 500))}
                rows={3}
                placeholder={t('customerApp.newOrder.commentPlaceholder')}
                className="w-full resize-none bg-transparent text-[17px] outline-none placeholder:text-(--app-hint)"
              />
            </div>
          </Section>
        </>
      ) : null}

      {error ? (
        <p className="px-4 text-center text-[15px] text-(--app-destructive)">{error}</p>
      ) : null}

      <MainAction
        webApp={webApp}
        text={t('customerApp.newOrder.submit')}
        disabled={!effectiveMode}
        progress={busy}
        onClick={() => void submit()}
      />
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
      zoomControl: false,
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
    <>
      <div ref={ref} className="h-48 bg-(--app-bg)" />
      <Cell
        onClick={locating ? undefined : () => void locate()}
        before={
          locating ? (
            <span className="flex size-7.5 items-center justify-center">
              <Loader2 className="size-5 animate-spin text-(--app-accent)" />
            </span>
          ) : (
            <IconTile icon={LocateFixed} color={TILE.blue} />
          )
        }
        title={t('customerApp.newOrder.myLocation')}
        tone="accent"
        subtitle={
          locError ? (
            <span className="text-(--app-destructive)">{t('customerApp.newOrder.locationError')}</span>
          ) : value ? (
            t('customerApp.newOrder.pointSet')
          ) : (
            t('customerApp.newOrder.tapMap')
          )
        }
      />
    </>
  );
}
