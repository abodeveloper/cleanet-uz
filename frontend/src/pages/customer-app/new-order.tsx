import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import L from 'leaflet';
import { useSearchParams } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import { Check, Home, Loader2, LocateFixed, MapPin, Send, Truck } from 'lucide-react';
import {
  configureLeafletIcons,
  getBrowserGeolocation,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
} from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppRequestWhen } from '@/modules/customer-app';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { Retry, haptic, useApp, useBackButton } from './shared';
import {
  Card,
  FloatingAction,
  Hero,
  IconBadge,
  PrimaryButton,
  Reveal,
  ScreenSkeleton,
  SectionTitle,
  Segmented,
} from './ui';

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

  // «Ishlarimiz» dan «Shunday buyurtma berish» — xizmat oldindan tanlanadi.
  const [params] = useSearchParams();
  const preset = params.get('service');
  const [mode, setMode] = useState<Mode | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>(preset ? [preset] : []);
  const [point, setPoint] = useState<Point | null>(null);
  const [address, setAddress] = useState('');
  const [when, setWhen] = useState<CustomerAppRequestWhen>('agree');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const both = Boolean(data && data.workshop.length > 0 && data.onSite.length > 0);
  // Bitta tur bo'lsa savol berilmaydi — u o'zi tanlangan.
  const presetMode: Mode | null =
    !data || !preset
      ? null
      : data.workshop.some((s) => s.id === preset)
        ? 'workshop'
        : data.onSite.some((s) => s.id === preset)
          ? 'on_site'
          : null;
  const effectiveMode: Mode | null = !data
    ? null
    : (mode ??
      presetMode ??
      (both ? null : data.onSite.length && !data.workshop.length ? 'on_site' : 'workshop'));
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
      const code = isAxiosError(e)
        ? (e.response?.data as { code?: string } | undefined)?.code
        : undefined;
      setError(
        code === 'OUTSIDE_SERVICE_AREA'
          ? t('customerApp.newOrder.errorOutsideArea')
          : status === 409
          ? t('customerApp.newOrder.errorPending')
          : status === 403
            ? t('customerApp.newOrder.errorDisabled')
            : t('customerApp.error'),
      );
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <SentScreen />;
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toggle = (id: string) => {
    haptic(webApp, 'select');
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  return (
    <div className="pb-40">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.newOrder.title')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.newOrder.subtitle')}</p>
      </Hero>

      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-6 px-5">
        {both ? (
          <Reveal>
            <div className="grid grid-cols-2 gap-3.5">
              {(['workshop', 'on_site'] as const).map((m) => {
                const on = effectiveMode === m;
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
                      'ca-press relative flex flex-col items-start gap-2 rounded-[22px] bg-(--card) p-4 text-left shadow-(--shadow) transition-shadow',
                    )}
                    style={on ? { boxShadow: '0 0 0 2.5px #3b82f6, var(--glow)' } : undefined}
                  >
                    {on ? (
                      <span
                        className="ca-pop absolute right-3 top-3 flex size-6 items-center justify-center rounded-full text-white"
                        style={{ background: 'var(--accent)' }}
                      >
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    ) : null}
                    <IconBadge
                      icon={m === 'workshop' ? Truck : Home}
                      
                      size={46}
                    />
                    <span className="text-[15.5px] font-bold leading-tight">
                      {t(`customerApp.newOrder.mode.${m}`)}
                    </span>
                    <span className="text-[12.5px] leading-snug text-(--muted)">
                      {t(`customerApp.newOrder.modeHint.${m}`)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Reveal>
        ) : null}

        {effectiveMode && services.length ? (
          <Reveal delay={60}>
            <SectionTitle>{t('customerApp.newOrder.servicesQ')}</SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              {services.map((s) => {
                const on = serviceIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggle(s.id)}
                    className="ca-press flex flex-col items-start rounded-[18px] px-4 py-3 text-left shadow-(--shadow) transition-all"
                    style={
                      on
                        ? { background: 'var(--accent)', color: '#fff' }
                        : { background: 'var(--card)' }
                    }
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="text-[15px] font-bold">{s.name}</span>
                      {on ? <Check className="size-4 shrink-0" strokeWidth={3} /> : null}
                    </span>
                    <span
                      className="mt-0.5 text-[12.5px]"
                      style={{ color: on ? 'rgba(255,255,255,.85)' : 'var(--muted)' }}
                    >
                      {s.price ?? t('customerApp.prices.byAgreement')}
                    </span>
                  </button>
                );
              })}
            </div>
          </Reveal>
        ) : null}

        {effectiveMode ? (
          <>
            <Reveal delay={120}>
              <SectionTitle>{t(`customerApp.newOrder.placeQ.${modeKey}`)}</SectionTitle>
              <Card className="space-y-3 p-3">
                <MapPicker
                  value={point}
                  onChange={(p, found) => {
                    setPoint(p);
                    if (found && !address.trim()) setAddress(found);
                  }}
                />
                <label className="flex items-center gap-2.5 rounded-[14px] bg-(--card-2) px-3.5 py-3">
                  <MapPin className="size-5 shrink-0 text-(--muted)" />
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value.slice(0, 300))}
                    placeholder={t('customerApp.newOrder.addressPlaceholder')}
                    className="w-full bg-transparent text-[15px] outline-none placeholder:text-(--muted)"
                  />
                </label>
              </Card>
            </Reveal>

            <Reveal delay={160}>
              <SectionTitle>{t(`customerApp.newOrder.whenQ.${modeKey}`)}</SectionTitle>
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
            </Reveal>

            <Reveal delay={200}>
              <SectionTitle>{t('customerApp.newOrder.commentQ')}</SectionTitle>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 500))}
                rows={3}
                placeholder={t('customerApp.newOrder.commentPlaceholder')}
                className="w-full resize-none rounded-[22px] bg-(--card) px-4 py-3.5 text-[15px] shadow-(--shadow) outline-none placeholder:text-(--muted)"
              />
            </Reveal>
          </>
        ) : null}
      </div>

      <FloatingAction>
        {error ? <p className="mb-2 text-center text-[13.5px] text-[#f43f5e]">{error}</p> : null}
        <PrimaryButton busy={busy} disabled={!effectiveMode} onClick={() => void submit()}>
          <Send className="size-5" />
          {t('customerApp.newOrder.submit')}
        </PrimaryButton>
        <p className="mt-2 text-center text-[12px] text-(--muted)">
          {t('customerApp.newOrder.submitHint')}
        </p>
      </FloatingAction>
    </div>
  );
}

function SentScreen() {
  const { t, go } = useApp();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-8 pb-24 text-center">
      <div className="relative">
        <span className="absolute -left-8 -top-6 text-[28px] ca-pop" style={{ animationDelay: '250ms' }}>
          ✨
        </span>
        <span className="absolute -right-7 top-2 text-[24px] ca-pop" style={{ animationDelay: '380ms' }}>
          🫧
        </span>
        <span
          className="ca-pop flex size-28 items-center justify-center rounded-full text-white"
          style={{ background: 'var(--accent)', boxShadow: 'var(--accent-shadow)' }}
        >
          <Check className="size-14" strokeWidth={3} />
        </span>
      </div>
      <h1 className="mt-8 text-[26px] font-extrabold tracking-tight">{t('customerApp.newOrder.sentTitle')}</h1>
      <p className="mt-2 text-[15.5px] text-(--muted)">{t('customerApp.newOrder.sentText')}</p>
      <FloatingAction>
        <PrimaryButton onClick={() => go()}>{t('customerApp.newOrder.toHome')}</PrimaryButton>
      </FloatingAction>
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
    <div>
      <div className="relative overflow-hidden rounded-[18px]">
        <div ref={ref} className="h-48 bg-(--card-2)" />
        <button
          type="button"
          disabled={locating}
          onClick={() => void locate()}
          className="ca-press absolute bottom-2.5 right-2.5 z-400 flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold text-white"
          style={{ background: 'var(--accent)', boxShadow: 'var(--accent-shadow)' }}
        >
          {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
          {t('customerApp.newOrder.myLocation')}
        </button>
      </div>
      <p className="mt-2 px-1 text-[12.5px]" style={{ color: locError ? '#f43f5e' : 'var(--muted)' }}>
        {locError
          ? t('customerApp.newOrder.locationError')
          : value
            ? t('customerApp.newOrder.pointSet')
            : t('customerApp.newOrder.tapMap')}
      </p>
    </div>
  );
}
