import { useCallback, useEffect, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CheckCircle2, Loader2, LocateFixed, Minus, Plus, Search, X } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import {
  locationBlockOf,
  phonePlatformOf,
  pickHerePosition,
  type HerePick,
  type LocationBlock,
  type TrackerFix,
} from '@/modules/customers/here-position';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import {
  formatGeocodeHit,
  getBrowserPosition,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
  searchAddresses,
  type GeocodeResult,
} from '@/lib/map-utils';

export type MapPick = { lat: number; lng: number; address: string | null };

/**
 * Xaritada belgilash — Kabinetdagi manzil tanlash naqshi: nuqta MARKAZDA
 * qotgan, xarita suriladi, manzil nomi o'zi yangilanadi; tepada qidiruv.
 * Koordinata, «Leaflet» yozuvi va mayda tugmalar yo'q (foydalanuvchi:
 * «mini app dagidek chiroyli»). Butun ekran ustida portal — forma yo'qolmaydi.
 */
export function MapPickDialog({
  initial,
  onClose,
  onPick,
  here,
}: {
  initial: { lat: number; lng: number } | null;
  onClose: () => void;
  onPick: (pick: MapPick) => void;
  /**
   * Haydovchi mijoz eshigida: «Shu yerda turibman» — telefon va mashina
   * trackeri BIRGA, `pickHerePosition` qoidasi bilan (eski `CustomerLocationPicker`
   * dagi himoya: noaniq GPS ogohlantiriladi, joylashuv o'chiq bo'lsa qadamlar).
   */
  here?: { label: string; hint: string; vehiclePosition?: () => Promise<TrackerFix | null> };
}) {
  const { t } = useTranslation();
  // Radix portali konteynerni KECHROQ qo'yadi — ref emas, holat (effekt shundan keyin).
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const [herePick, setHerePick] = useState<HerePick | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number }>(() => {
    if (initial) return initial;
    const [lat, lng] = getDefaultMapCenter();
    return { lat, lng };
  });
  const [label, setLabel] = useState<{ primary: string; secondary: string; short: string } | null>(null);
  const [resolving, setResolving] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<GeocodeResult[]>([]);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const el = box;
    if (!el) return;
    const map = L.map(el, { zoomControl: false, attributionControl: false }).setView(
      [center.lat, center.lng],
      initial ? 17 : 12,
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    map.on('moveend', () => {
      const c = map.getCenter();
      setCenter({ lat: c.lat, lng: c.lng });
    });
    // Qo'lda surilsa «telefondan olindi» endi rost emas.
    map.on('dragstart', () => {
      setHerePick(null);
      circleRef.current?.remove();
      circleRef.current = null;
    });
    mapRef.current = map;
    const id = window.setTimeout(() => safeInvalidateMapSize(map), 60);
    return () => {
      window.clearTimeout(id);
      map.remove();
      mapRef.current = null;
    };
    // Faqat konteyner paydo bo'lganda — keyin markaz xarita hodisasidan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box]);

  // Markaz o'zgarsa — manzil nomi (biroz kutib, har siljishda so'ramasin).
  useEffect(() => {
    let alive = true;
    const id = window.setTimeout(async () => {
      setResolving(true);
      try {
        const r = await reverseGeocode(center.lat, center.lng);
        if (!alive) return;
        if (r) {
          const f = formatGeocodeHit(r.displayName);
          // «9/1» — yolg'iz uy raqami sarlavha emas: ko'cha bilan birga.
          const rest = f.secondary.split(' · ').filter(Boolean);
          const isHouse = /^\d+[\w/-]*$/.test(f.primary) && rest.length > 0;
          setLabel({
            primary: isHouse ? `${rest[0]}, ${f.primary}` : f.primary,
            secondary: isHouse ? rest.slice(1).join(' · ') : f.secondary,
            short: f.shortAddress,
          });
        } else setLabel(null);
      } finally {
        if (alive) setResolving(false);
      }
    }, 450);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [center.lat, center.lng]);

  // Qidiruv — yozish to'xtagach.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return;
    let alive = true;
    const id = window.setTimeout(async () => {
      const list = await searchAddresses(q).catch(() => []);
      if (alive) setHits(list.slice(0, 5));
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [query]);

  const goTo = (lat: number, lng: number, zoom = 17) => mapRef.current?.setView([lat, lng], zoom);
  function zoomIn() {
    mapRef.current?.zoomIn();
  }
  function zoomOut() {
    mapRef.current?.zoomOut();
  }
  // «Shu yerda turibman» (faqat `here` berilganda).
  const [hereBlock, setHereBlock] = useState<LocationBlock | null>(null);
  const [hereBusy, setHereBusy] = useState(false);
  const hereRef = useRef(here);
  useEffect(() => {
    hereRef.current = here;
  });
  const busyRef = useRef(false);
  const runHere = useCallback(async () => {
    const h = hereRef.current;
    if (!h || busyRef.current) return;
    busyRef.current = true;
    setHereBusy(true);
    try {
      const [phoneRes, trackerRes] = await Promise.allSettled([
        getBrowserPosition(),
        h.vehiclePosition?.() ?? Promise.resolve(null),
      ]);
      const phone = phoneRes.status === 'fulfilled' ? phoneRes.value : null;
      const tracker = trackerRes.status === 'fulfilled' ? trackerRes.value : null;
      const pick = pickHerePosition(phone, tracker);
      if (!pick) {
        const code = phoneRes.status === 'rejected' && phoneRes.reason instanceof Error ? phoneRes.reason.message : 'unavailable';
        setHerePick(null);
        setHereBlock(locationBlockOf({ errorCode: code, secure: window.isSecureContext }));
        return;
      }
      setHereBlock(null);
      const map = mapRef.current;
      if (map) {
        map.setView([pick.lat, pick.lng], 18);
        circleRef.current?.remove();
        circleRef.current =
          pick.accuracy != null
            ? L.circle([pick.lat, pick.lng], {
                radius: Math.max(pick.accuracy, 5),
                color: pick.poor ? '#d97706' : '#2563eb',
                fillColor: pick.poor ? '#f59e0b' : '#3b82f6',
                fillOpacity: 0.12,
                weight: 2,
              }).addTo(map)
            : null;
      }
      setHerePick(pick);
    } finally {
      busyRef.current = false;
      setHereBusy(false);
    }
  }, []);
  // Joylashuv yoqib qaytilsa — o'zi qayta urinadi.
  useEffect(() => {
    if (!hereBlock || hereBlock === 'insecure' || hereBlock === 'unsupported') return;
    const retry = () => {
      if (document.visibilityState === 'visible') void runHere();
    };
    document.addEventListener('visibilitychange', retry);
    window.addEventListener('focus', retry);
    const timer = window.setInterval(retry, 5_000);
    return () => {
      document.removeEventListener('visibilitychange', retry);
      window.removeEventListener('focus', retry);
      window.clearInterval(timer);
    };
  }, [hereBlock, runHere]);

  const locate = async () => {
    setLocating(true);
    try {
      const p = await getBrowserPosition();
      goTo(p.lat, p.lng);
    } catch {
      // Ruxsat yo'q yoki joy aniqlanmadi — xarita o'z joyida qoladi.
    } finally {
      setLocating(false);
    }
  };
  const showHits = query.trim().length >= 3 && hits.length > 0;

  // Radix oynasi — «Buyurtma ochish» yon paneli (o'zi ham Radix modal) ustida
  // ICHKI oyna bo'ladi. Oddiy portal panel tashqarisida «o'lik» edi: xarita
  // sudralmas, qidiruvga yozilmasdi (foydalanuvchi: «qotib qolyapti»).
  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/45" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[80] flex items-center justify-center p-0 outline-none sm:p-6"
        >
          <DialogPrimitive.Title className="sr-only">{t('operatorCall.mapPick.selected')}</DialogPrimitive.Title>
      <div className="relative flex h-full w-full max-w-3xl flex-col overflow-hidden bg-background shadow-2xl sm:h-[88vh] sm:rounded-2xl">
        <div ref={setBox} className="absolute inset-0 z-0" />

        {/* Qidiruv */}
        <div className="absolute inset-x-3 top-3 z-[2] flex gap-2 sm:inset-x-4 sm:top-4">
          <div className="relative flex-1">
            <label className="flex h-12 items-center gap-2.5 rounded-2xl bg-card px-4 shadow-lg ring-1 ring-black/5">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('operatorCall.mapPick.search')}
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
              />
              {query ? (
                <button type="button" aria-label={t('operatorCall.mapPick.clear')} onClick={() => setQuery('')}>
                  <X className="size-4 text-muted-foreground" />
                </button>
              ) : null}
            </label>
            {showHits ? (
              <div className="absolute inset-x-0 top-14 overflow-hidden rounded-2xl bg-card p-1.5 shadow-xl ring-1 ring-black/5">
                {hits.map((h, i) => {
                  const f = formatGeocodeHit(h.displayName);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        goTo(h.lat, h.lng);
                        setQuery('');
                        setHits([]);
                      }}
                      className="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-muted"
                    >
                      <span className="block text-sm font-semibold">{f.primary}</span>
                      {f.secondary ? <span className="block text-xs text-muted-foreground">{f.secondary}</span> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            aria-label={t('common.actions.close')}
            onClick={onClose}
            className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-card shadow-lg ring-1 ring-black/5"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Markazdagi nuqta — xarita uning ostida suriladi */}
        <div className="pointer-events-none absolute left-1/2 top-[45%] z-[1] flex -translate-x-1/2 -translate-y-full flex-col items-center">
          <span className="whitespace-nowrap rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-bold text-white shadow-lg">
            {t('operatorCall.mapPick.pinLabel')}
          </span>
          <span className="h-2.5 w-0.5 bg-slate-900" />
          <span className="size-9 rounded-full border-4 border-white bg-primary shadow-lg" />
          <span className="h-4 w-0.5 bg-primary" />
        </div>
        <span className="pointer-events-none absolute left-1/2 top-[45%] z-[1] h-1.5 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/25" />

        {/* O'ngdagi tugmalar */}
        <div className="absolute right-3 top-1/2 z-[2] flex -translate-y-1/2 flex-col gap-2 sm:right-4">
          <button
            type="button"
            aria-label="+"
            onClick={zoomIn}
            className="flex size-11 items-center justify-center rounded-2xl bg-card shadow-lg ring-1 ring-black/5"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            aria-label="−"
            onClick={zoomOut}
            className="flex size-11 items-center justify-center rounded-2xl bg-card shadow-lg ring-1 ring-black/5"
          >
            <Minus className="size-5" />
          </button>
          <button
            type="button"
            aria-label={t('operatorCall.mapPick.myLocation')}
            onClick={() => void locate()}
            className="flex size-11 items-center justify-center rounded-2xl bg-card text-primary shadow-lg ring-1 ring-black/5"
          >
            {locating ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className="size-5" />}
          </button>
        </div>

        {/* Pastki panel */}
        <div className="absolute inset-x-0 bottom-0 z-[2] rounded-t-3xl bg-card px-5 pb-5 pt-4 shadow-[0_-12px_30px_-18px_rgba(15,23,42,.45)]">
          <p className="text-[11.5px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('operatorCall.mapPick.selected')}
          </p>
          <p className="mt-1 text-lg font-extrabold leading-tight">
            {resolving && !label ? t('operatorCall.mapPick.resolving') : (label?.primary ?? t('operatorCall.mapPick.unnamed'))}
          </p>
          {label?.secondary ? <p className="mt-0.5 text-sm text-muted-foreground">{label.secondary}</p> : null}
          {here ? (
            <div className="mt-3 space-y-2">
              <Button type="button" variant="secondary" className="h-11 w-full" disabled={hereBusy} onClick={() => void runHere()}>
                {hereBusy ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
                {here.label}
              </Button>
              {hereBlock ? (
                <InfoCallout tone="warning" size="sm" title={t(`customers.location.here.${hereBlock}Title`)}>
                  <p>
                    {hereBlock === 'off' || hereBlock === 'denied'
                      ? t(`customers.location.here.${hereBlock}.${phonePlatformOf(navigator.userAgent)}`)
                      : t(`customers.location.here.${hereBlock}`)}
                  </p>
                  <p className="mt-1">{t('customers.location.here.manual')}</p>
                </InfoCallout>
              ) : herePick?.poor ? (
                <InfoCallout tone="warning" size="sm">
                  {herePick.accuracy != null
                    ? t('customers.location.here.poor', { m: Math.round(herePick.accuracy) })
                    : t('customers.location.here.poorUnknown')}
                </InfoCallout>
              ) : herePick ? (
                <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5 shrink-0" />
                  {herePick.source === 'tracker'
                    ? t('customers.location.here.fromTracker')
                    : t('customers.location.here.fromPhone', { m: Math.round(herePick.accuracy ?? 0) })}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">{here.hint}</p>
              )}
            </div>
          ) : (
            <p className="mt-2.5 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              {t('operatorCall.mapPick.hint')}
            </p>
          )}
          <div className="mt-3 flex gap-2.5">
            <Button type="button" variant="outline" className="h-12 flex-1" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              type="button"
              className="h-12 flex-[2]"
              onClick={() => onPick({ lat: center.lat, lng: center.lng, address: label?.short ?? null })}
            >
              {t('operatorCall.mapPick.confirm')}
            </Button>
          </div>
        </div>
      </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
