import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Briefcase, ChevronLeft, Home, Loader2, LocateFixed, MapPin, Plus, Search, X } from 'lucide-react';
import { getBrowserGeolocation, getDefaultMapCenter, safeInvalidateMapSize } from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { ADDRESS_SEP } from '@/modules/customers/address-details';
import {
  customerAppApi,
  type CustomerAppGeoHit,
  type CustomerAppSavedAddress,
} from '@/modules/customer-app';
import { haptic, useApp, useBackButton } from './shared';
import { PrimaryButton, ScreenPortal } from './ui';

export const addressesKey = ['customer-app', 'addresses'] as const;

type Point = { lat: number; lng: number };
type Label = CustomerAppSavedAddress['label'];

/** Manzil nomi — «Uy», «Ishxona» yoki mijoz yozgani. */
export function addressTitle(t: (k: string) => string, a: Pick<CustomerAppSavedAddress, 'label' | 'name'>): string {
  if (a.label === 'home') return t('customerApp.address.home');
  if (a.label === 'work') return t('customerApp.address.work');
  return a.name?.trim() || t('customerApp.address.other');
}

export const ADDRESS_ICON = { home: Home, work: Briefcase, other: MapPin } as const;

/**
 * Manzil kiritish — Uzum Tezkor naqshi (foydalanuvchi so'ragan): nuqta
 * ekran MARKAZIDA qotib turadi, xarita uning ostida suriladi, pastdagi
 * manzil nomi to'xtagan joyga o'zi yangilanadi (server — xodim formasi
 * bilan BITTA qidiruv servisi). Keyin tafsilotlar va nom (Uy, Ishxona…).
 * Butun ekran ustida ochiladi — buyurtma formasidagi kiritilgan ma'lumot
 * yo'qolmaydi.
 */
export function AddressEditor({
  initial,
  onDone,
  onClose,
  local = false,
}: {
  initial?: CustomerAppSavedAddress | null;
  onDone: (saved: CustomerAppSavedAddress) => void;
  onClose: () => void;
  /**
   * Mehmon — manzil «Manzillarim» ga SAQLANMAYDI (shaxsiy endpoint), faqat
   * shu so'rovga qo'yiladi (`id: 'local'`). «Uy / Ishxona» tanlovi yo'q.
   */
  local?: boolean;
}) {
  // Nuqtasiz manzil (xodim yozgan) — avval xaritada belgilanadi.
  const [step, setStep] = useState<'map' | 'details'>(initial?.location ? 'details' : 'map');
  const [point, setPoint] = useState<Point | null>(initial?.location ?? null);
  const [address, setAddress] = useState(initial?.address ?? '');
  const back = useCallback(() => (step === 'details' && !initial?.location ? setStep('map') : onClose()), [step, initial?.location, onClose]);
  useBackButton(back);

  return (
    <ScreenPortal>
    <div className="fixed inset-0 z-50 bg-(--bg)">
      {step === 'map' ? (
        <MapStep
          start={point}
          startAddress={address}
          onBack={onClose}
          onPick={(p, a) => {
            setPoint(p);
            setAddress(a);
            setStep('details');
          }}
        />
      ) : (
        <DetailsStep
          local={local}
          initial={initial ?? null}
          point={point!}
          address={address}
          onChangePlace={() => setStep('map')}
          onBack={back}
          onDone={onDone}
        />
      )}
    </div>
    </ScreenPortal>
  );
}

function MapStep({
  start,
  startAddress,
  onBack,
  onPick,
}: {
  start: Point | null;
  startAddress: string;
  onBack: () => void;
  onPick: (p: Point, address: string) => void;
}) {
  const { t, webApp } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [center, setCenter] = useState<Point | null>(start);
  const [label, setLabel] = useState(startAddress);
  const [resolving, setResolving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<CustomerAppGeoHit[]>([]);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);
  const seq = useRef(0);

  // Nuqta to'xtagan joyning nomi — kechikkan javob yangisini bosmasin (`seq`).
  const resolve = useCallback(async (p: Point) => {
    const my = ++seq.current;
    setResolving(true);
    try {
      const hit = await customerAppApi.geoReverse(p.lat, p.lng);
      if (my === seq.current) setLabel(hit?.displayName ?? '');
    } catch {
      if (my === seq.current) setLabel('');
    } finally {
      if (my === seq.current) setResolving(false);
    }
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const c = start ?? null;
    const map = L.map(ref.current, {
      center: (c ? [c.lat, c.lng] : getDefaultMapCenter()) as L.LatLngExpression,
      zoom: c ? 17 : 13,
      attributionControl: false,
      zoomControl: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    let timer = 0;
    map.on('movestart', () => setMoving(true));
    map.on('moveend', () => {
      setMoving(false);
      const m = map.getCenter();
      const p = { lat: m.lat, lng: m.lng };
      setCenter(p);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void resolve(p), 350);
    });
    mapRef.current = map;
    const id = window.setTimeout(() => safeInvalidateMapSize(map), 150);
    // Ochilishi bilan markazdagi nuqta — mijoz surmasa ham tasdiqlay oladi.
    const first = map.getCenter();
    setCenter({ lat: first.lat, lng: first.lng });
    if (!c || !startAddress) void resolve({ lat: first.lat, lng: first.lng });
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
    // Xarita bir marta quriladi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Qidiruv — yozib bo'lgach (350 ms), kamida 3 harf.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return;
    const id = window.setTimeout(() => {
      customerAppApi
        .geoSearch(q)
        .then(setHits)
        .catch(() => setHits([]));
    }, 350);
    return () => window.clearTimeout(id);
  }, [query]);

  const flyTo = (p: Point, zoom = 17) => mapRef.current?.setView([p.lat, p.lng], zoom);

  const locate = async () => {
    setLocating(true);
    setLocError(false);
    try {
      const [lat, lng] = await getBrowserGeolocation({ enableHighAccuracy: true, timeout: 10_000 });
      haptic(webApp, 'tap');
      flyTo({ lat, lng }, 18);
    } catch {
      setLocError(true);
    } finally {
      setLocating(false);
    }
  };

  const ready = Boolean(center) && !moving && !resolving;

  return (
    <div className="absolute inset-0">
      <div ref={ref} className="absolute inset-0 bg-(--card-2)" />

      {/* Markazdagi nuqta — xarita uning ostida suriladi. */}
      <div className="pointer-events-none absolute left-1/2 top-[42%] z-500 flex -translate-x-1/2 -translate-y-full flex-col items-center">
        <span
          className={cn(
            'mb-1 whitespace-nowrap rounded-[12px] px-3 py-1.5 text-[12.5px] font-bold text-white transition-opacity',
            moving ? 'opacity-0' : 'opacity-100',
          )}
          style={{ background: '#0f2233' }}
        >
          {t('customerApp.address.pinHint')}
        </span>
        <span
          className={cn('block size-8 rounded-full border-4 border-white transition-transform', moving && '-translate-y-2')}
          style={{ background: 'var(--accent)', boxShadow: '0 6px 14px -4px rgba(11,60,100,.6)' }}
        />
        <span className="block h-4 w-0.5" style={{ background: 'var(--accent)' }} />
      </div>
      <span className="pointer-events-none absolute left-1/2 top-[42%] z-500 h-1.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/25" />

      {/* Tepada: orqaga va qidiruv. */}
      <div className="absolute inset-x-4 top-4 z-600">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('customerApp.address.back')}
            className="ca-press flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-(--card) shadow-(--shadow)"
          >
            <ChevronLeft className="size-5" />
          </button>
          <label className="flex h-12 flex-1 items-center gap-2 rounded-[14px] bg-(--card) px-3.5 shadow-(--shadow)">
            <Search className="size-[18px] shrink-0 text-(--muted)" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 120))}
              placeholder={t('customerApp.address.searchPlaceholder')}
              className="w-full bg-transparent text-[15px] outline-none placeholder:text-(--muted)"
            />
            {query ? (
              <button type="button" aria-label={t('customerApp.address.clear')} onClick={() => setQuery('')}>
                <X className="size-4 text-(--muted)" />
              </button>
            ) : null}
          </label>
        </div>
        {hits.length && query.trim().length >= 3 ? (
          // Ko'pi bilan 5 ta, balandligi cheklangan va ICHI aylanadi —
          // ilgari uzun ro'yxat ekrandan oshib, oxirgi qatorga yetib bo'lmasdi.
          <div
            className="mt-2 max-h-[45vh] overflow-y-auto overscroll-contain rounded-[14px] bg-(--card) shadow-(--shadow)"
            style={{ touchAction: 'pan-y' }}
          >
            {hits.slice(0, 5).map((h, i) => (
              <button
                key={`${h.lat},${h.lng},${i}`}
                type="button"
                onClick={() => {
                  haptic(webApp, 'select');
                  setHits([]);
                  setQuery('');
                  flyTo(h);
                }}
                className={cn('flex w-full items-center gap-3 px-3.5 py-3 text-left', i > 0 && 'border-t border-(--line)')}
              >
                <MapPin className="size-4 shrink-0 text-(--muted)" />
                <span className="min-w-0">
                  <span className="block truncate text-[14.5px] font-bold">{hitTitle(h.displayName).title}</span>
                  {hitTitle(h.displayName).sub ? (
                    <span className="block truncate text-[12.5px] text-(--muted)">{hitTitle(h.displayName).sub}</span>
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <button
        type="button"
        disabled={locating}
        onClick={() => void locate()}
        aria-label={t('customerApp.newOrder.myLocation')}
        className="ca-press absolute bottom-[232px] right-4 z-600 flex size-12 items-center justify-center rounded-full bg-(--card) text-(--accent) shadow-(--shadow)"
      >
        {locating ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className="size-5" />}
      </button>

      {/* Pastda: nuqtaning manzili va tasdiq. */}
      <div className="absolute inset-x-0 bottom-0 z-600 rounded-t-[22px] bg-(--card) px-4 pb-[max(env(safe-area-inset-bottom),20px)] pt-4 shadow-[0_-10px_30px_-18px_rgba(15,34,51,.45)]">
        <p className="text-[11.5px] font-bold uppercase tracking-wider text-(--muted)">{t('customerApp.address.title')}</p>
        <p className="mt-1 min-h-[44px] text-[17px] font-extrabold leading-snug">
          {!center
            ? t('customerApp.address.moveMap')
            : moving || resolving
              ? <span className="text-(--muted)">{t('customerApp.address.resolving')}</span>
              : label || t('customerApp.address.unnamed')}
        </p>
        <p className="mt-1.5 rounded-[12px] bg-(--card-2) px-3 py-2 text-[12.5px] text-(--muted)">
          {locError ? t('customerApp.newOrder.locationError') : t('customerApp.address.mapHint')}
        </p>
        <PrimaryButton
          className="mt-3"
          disabled={!ready}
          onClick={() => {
            if (!center) return;
            haptic(webApp, 'tap');
            onPick(center, label);
          }}
        >
          {t('customerApp.address.confirm')}
        </PrimaryButton>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  max,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  inputMode?: 'numeric' | 'text';
}) {
  return (
    <label className="block rounded-[12px] bg-(--card-2) px-3 py-2">
      <span className="block text-[11.5px] text-(--muted)">{label}</span>
      <input
        value={value}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value.slice(0, max))}
        className="w-full bg-transparent text-[16px] font-bold outline-none"
      />
    </label>
  );
}

function DetailsStep({
  initial,
  point,
  address: startAddress,
  onChangePlace,
  onBack,
  onDone,
  local = false,
}: {
  initial: CustomerAppSavedAddress | null;
  point: Point;
  address: string;
  onChangePlace: () => void;
  onBack: () => void;
  onDone: (saved: CustomerAppSavedAddress) => void;
  local?: boolean;
}) {
  const { t, webApp } = useApp();
  const qc = useQueryClient();
  const [address, setAddress] = useState(startAddress);
  const [entrance, setEntrance] = useState(initial?.entrance ?? '');
  const [floor, setFloor] = useState(initial?.floor ?? '');
  const [apartment, setApartment] = useState(initial?.apartment ?? '');
  const [landmark, setLandmark] = useState(initial?.landmark ?? '');
  const [label, setLabel] = useState<Label>(initial?.label ?? 'home');
  const [name, setName] = useState(initial?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const placeChanged =
    Boolean(initial) &&
    (initial!.location?.lat !== point.lat || initial!.location?.lng !== point.lng);
  if (placeChanged && address === initial!.address && startAddress !== initial!.address) setAddress(startAddress);

  const save = async () => {
    if (!address.trim()) {
      setError(t('customerApp.address.needAddress'));
      return;
    }
    if (local) {
      const draft = {
        address: address.trim(),
        entrance: entrance.trim() || null,
        floor: floor.trim() || null,
        apartment: apartment.trim() || null,
        landmark: landmark.trim() || null,
      };
      haptic(webApp, 'success');
      onDone({
        id: 'local',
        label: 'other',
        name: null,
        location: point,
        hasLift: null,
        ...draft,
        full: fullAddressText(draft),
      });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await customerAppApi.saveAddress(
        {
          label,
          name: label === 'other' ? name.trim() || null : null,
          address: address.trim(),
          lat: point.lat,
          lng: point.lng,
          entrance: entrance.trim() || null,
          floor: floor.trim() || null,
          apartment: apartment.trim() || null,
          landmark: landmark.trim() || null,
        },
        initial?.id,
      );
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: addressesKey });
      onDone(saved);
    } catch {
      haptic(webApp, 'error');
      setError(t('customerApp.address.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const labels: { key: Label; icon: typeof Home; text: string }[] = [
    { key: 'home', icon: Home, text: t('customerApp.address.home') },
    { key: 'work', icon: Briefcase, text: t('customerApp.address.work') },
    { key: 'other', icon: Plus, text: t('customerApp.address.otherName') },
  ];

  return (
    <div className="absolute inset-0 overflow-y-auto pb-32">
      <div className="mx-auto max-w-lg px-4 pt-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('customerApp.address.back')}
            className="ca-press flex size-10 items-center justify-center rounded-[12px] bg-(--card) shadow-(--shadow)"
          >
            <ChevronLeft className="size-5" />
          </button>
          <h1 className="text-[20px] font-extrabold">{t('customerApp.address.detailsTitle')}</h1>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-[18px] bg-(--card) p-3 shadow-(--shadow)">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px]" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
            <MapPin className="size-5" />
          </span>
          <textarea
            value={address}
            rows={2}
            onChange={(e) => setAddress(e.target.value.replace(/\n/g, ' ').slice(0, 300))}
            aria-label={t('customerApp.address.title')}
            className="min-w-0 flex-1 resize-none bg-transparent text-[15px] font-bold leading-snug outline-none"
          />
          <button type="button" onClick={onChangePlace} className="shrink-0 text-[13.5px] font-bold text-(--accent)">
            {t('customerApp.address.onMap')}
          </button>
        </div>

        <div className="mt-4 rounded-[18px] bg-(--card) p-4 shadow-(--shadow)">
          <div className="grid grid-cols-3 gap-2">
            <Field label={t('customerApp.address.entrance')} value={entrance} onChange={setEntrance} max={10} inputMode="numeric" />
            <Field label={t('customerApp.address.floor')} value={floor} onChange={setFloor} max={10} inputMode="numeric" />
            <Field label={t('customerApp.address.apartment')} value={apartment} onChange={setApartment} max={10} />
          </div>
          <div className="mt-2">
            <Field label={t('customerApp.address.landmark')} value={landmark} onChange={setLandmark} max={150} />
          </div>
        </div>

        {local ? null : (
        <div className="mt-4 rounded-[18px] bg-(--card) p-4 shadow-(--shadow)">
          <p className="text-[15px] font-extrabold">{t('customerApp.address.nameQ')}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {labels.map((l) => (
              <button
                key={l.key}
                type="button"
                onClick={() => {
                  haptic(webApp, 'select');
                  setLabel(l.key);
                }}
                className="ca-press flex h-10 items-center gap-1.5 rounded-[12px] px-3.5 text-[14px] font-semibold"
                style={label === l.key ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card-2)' }}
              >
                <l.icon className="size-4" />
                {l.text}
              </button>
            ))}
          </div>
          {label === 'other' ? (
            <div className="mt-2.5">
              <Field label={t('customerApp.address.namePlaceholder')} value={name} onChange={setName} max={40} />
            </div>
          ) : null}
        </div>
        )}
        {error ? <p className="mt-3 text-center text-[13.5px] text-(--danger)">{error}</p> : null}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-lg bg-gradient-to-t from-(--bg) via-(--bg) to-transparent px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-6">
        <PrimaryButton busy={busy} onClick={() => void save()}>
          {local ? t('customerApp.address.useForRequest') : t('customerApp.address.save')}
        </PrimaryButton>
      </div>
    </div>
  );
}

/** «Uzar ko'chasi, Yangi Chashtepa, Sergeli, Toshkent, 100000, O'zbekiston» → nom + 2 qism. */
function hitTitle(display: string): { title: string; sub: string } {
  const parts = display
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d{5,6}$/.test(p) && !/^(o[‘'’`ʻ]?zbekiston|uzbekistan|узбекистан|ўзбекистон)$/i.test(p));
  if (/^\d+[\w/-]*$/.test(parts[0] ?? '') && parts[1]) {
    return { title: `${parts[1]}, ${parts[0]}`, sub: parts.slice(2, 4).join(', ') };
  }
  return { title: parts[0] ?? display, sub: parts.slice(1, 3).join(', ') };
}

/**
 * Haydovchi o'qiydigan to'liq manzil — server `fullAddressText` bilan BIR
 * shakl («Uzar ko‘chasi, 62 · 2-podyezd, 5-qavat · Mo‘ljal: Makro yonida»).
 * Operator o'qiydi — o'zbekcha.
 */
export function fullAddressText(a: {
  address: string;
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
}): string {
  const parts = [
    a.entrance ? `${a.entrance}-podyezd` : null,
    a.floor ? `${a.floor}-qavat` : null,
    a.apartment ? `${a.apartment}-xonadon` : null,
  ].filter(Boolean);
  return [a.address, parts.length ? parts.join(', ') : null, a.landmark ? `Mo‘ljal: ${a.landmark}` : null]
    .filter(Boolean)
    .join(ADDRESS_SEP)
    .slice(0, 300);
}
