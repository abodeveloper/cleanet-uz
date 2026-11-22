import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import L from 'leaflet';
import { useSearchParams } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import { Check, Home, Loader2, LocateFixed, MapPin, Plus, Send, Truck, X } from 'lucide-react';
import {
  configureLeafletIcons,
  getBrowserGeolocation,
  getDefaultMapCenter,
  reverseGeocode,
  safeInvalidateMapSize,
} from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppRequestWhen } from '@/modules/customer-app';
import { DecimalField, ServiceArt, fmtNumber, parseSize } from './art';
import { useCatalog } from './info';
import { orderKey, overviewKey } from './orders';
import { Retry, haptic, money, useApp, useBackButton } from './shared';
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
 * botdagi bilan AYNAN bir yo'ldan yozadi («Murojaatlar»), xizmat nomi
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
  // «Yana shunday buyurtma» — o'sha buyurtmaning xizmatlari va turi; forma
  // o'zi to'ldiriladi, so'rov esa faqat «Yuborish» bilan (o'zi ketmaydi).
  const from = Number(params.get('from')) || null;
  const { data: source } = useQuery({
    queryKey: orderKey(from ?? 0, locale),
    queryFn: () => customerAppApi.order(from!, locale),
    enabled: Boolean(from),
  });
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  const [mode, setMode] = useState<Mode | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>(preset ? [preset] : []);
  const [point, setPoint] = useState<Point | null>(null);
  const [address, setAddress] = useState('');
  const [addrKey, setAddrKey] = useState<string | null>(null);
  const addresses = overview?.addresses ?? [];
  // Oldindan to'ldirish — render paytida bir marta (effektsiz, React naqshi).
  const [seeded, setSeeded] = useState<number | null>(null);
  if (source?.reorder && seeded !== source.orderNumber) {
    setSeeded(source.orderNumber);
    setMode((m) => m ?? source.reorder!.mode);
    setServiceIds((ids) => (ids.length ? ids : source.reorder!.serviceIds));
  }
  // Asosiy manzil bo'lsa — oldindan tanlangan (mijoz o'zgartira oladi).
  if (addrKey === null && addresses.length) {
    const first = addresses[0];
    setAddrKey(first.key);
    setAddress(first.address);
    setPoint(first.location);
  }
  const [when, setWhen] = useState<CustomerAppRequestWhen>('agree');
  const [comment, setComment] = useState('');
  const [sizes, setSizes] = useState<Record<string, { w: string; l: string }[]>>({});
  const [counts, setCounts] = useState<Record<string, string>>({});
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
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  // Har xizmatning buyumlari: m² — har gilam o'lchami, dona/kg — soni.
  const sizesOf = (id: string) => sizes[id] ?? [{ w: '', l: '' }];
  const qtyOf = (sv: (typeof chosen)[number]) =>
    sv.unit === 'sq_meter'
      ? sizesOf(sv.id).reduce((a, r) => a + (parseSize(r.w) ?? 0) * (parseSize(r.l) ?? 0), 0)
      : (parseSize(counts[sv.id] ?? '') ?? 0);
  const estimate = chosen.reduce((sum, sv) => sum + (sv.rate ? qtyOf(sv) * sv.rate : 0), 0);
  /** Operatorga — o'lchamlar so'rov izohining boshida (bot so'rovi bilan bir maydon). */
  const itemsSummary = chosen
    .map((sv) => {
      if (sv.unit === 'sq_meter') {
        const list = sizesOf(sv.id)
          .map((r) => [parseSize(r.w), parseSize(r.l)])
          .filter(([a, b]) => a && b)
          .map(([a, b]) => `${fmtNumber(a!)}×${fmtNumber(b!)}`);
        return list.length ? `${sv.name}: ${list.join('; ')} m` : null;
      }
      const n = parseSize(counts[sv.id] ?? '');
      return n ? `${sv.name}: ${fmtNumber(n)} ${sv.unit === 'kg' ? 'kg' : t('customerApp.calc.pieces')}` : null;
    })
    .filter(Boolean)
    .join('\n');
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
        comment: [itemsSummary, comment.trim()].filter(Boolean).join('\n').slice(0, 500) || null,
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
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  // Buyurtma qabul qilinmaydi yoki ochiq so'rov bor — forma ochilmaydi
  // (server ham rad etardi; mijoz to'ldirib bo'lgach bilmasin).
  if (overview && (!overview.ordering || overview.request)) {
    return (
      <div className="pb-16">
        <Hero className="pb-16">
          <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.newOrder.title')}</h1>
        </Hero>
        <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-4 px-5">
          <Card className="p-5 text-center">
            <p className="text-[15px] leading-relaxed">
              {overview.request ? t('customerApp.newOrder.errorPending') : t('customerApp.newOrder.errorDisabled')}
            </p>
          </Card>
          <PrimaryButton variant="soft" onClick={() => go()}>
            {t('customerApp.newOrder.toHome')}
          </PrimaryButton>
        </div>
      </div>
    );
  }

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
                      'ca-press relative flex flex-col items-start gap-2 rounded-[16px] bg-(--card) p-4 text-left shadow-(--shadow) transition-shadow',
                    )}
                    style={on ? { boxShadow: '0 0 0 2.5px var(--accent), var(--shadow)' } : undefined}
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
                    className="ca-press relative flex flex-col items-start rounded-[16px] bg-(--card) p-3.5 text-left shadow-(--shadow) transition-all"
                    style={on ? { boxShadow: '0 0 0 2.5px var(--accent), var(--shadow)' } : undefined}
                  >
                    {on ? (
                      <span
                        className="ca-pop absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full text-white"
                        style={{ background: 'var(--accent)' }}
                      >
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    ) : null}
                    <ServiceArt name={s.name} size={46} />
                    <span className="mt-2 text-[15px] font-bold leading-tight">{s.name}</span>
                    <span className="mt-0.5 text-[12.5px] text-(--muted)">
                      {s.price ?? t('customerApp.prices.byAgreement')}
                    </span>
                  </button>
                );
              })}
            </div>
          </Reveal>
        ) : null}

        {chosen.length ? (
          <Reveal delay={90}>
            <SectionTitle>{t('customerApp.newOrder.itemsQ')}</SectionTitle>
            <div className="space-y-2.5">
              {chosen.map((sv) => (
                <Card key={sv.id} className="p-3.5">
                  <div className="mb-2.5 flex items-center gap-2.5">
                    <ServiceArt name={sv.name} size={34} />
                    <p className="flex-1 text-[15px] font-bold">{sv.name}</p>
                    {sv.rate ? (
                      <span className="text-[13px] font-semibold tabular-nums text-(--muted)">
                        ≈ {money(t, Math.round(qtyOf(sv) * sv.rate))}
                      </span>
                    ) : null}
                  </div>
                  {sv.unit === 'sq_meter' ? (
                    <div className="space-y-2">
                      {sizesOf(sv.id).map((r, idx) => (
                        <div key={idx} className="flex items-end gap-2">
                          <div className="grid flex-1 grid-cols-2 gap-2">
                            <DecimalField
                              label={t('customerApp.calc.width')}
                              value={r.w}
                              suffix="m"
                              onChange={(v) => setSizes((m) => ({ ...m, [sv.id]: sizesOf(sv.id).map((x, k) => (k === idx ? { ...x, w: v } : x)) }))}
                            />
                            <DecimalField
                              label={t('customerApp.calc.length')}
                              value={r.l}
                              suffix="m"
                              onChange={(v) => setSizes((m) => ({ ...m, [sv.id]: sizesOf(sv.id).map((x, k) => (k === idx ? { ...x, l: v } : x)) }))}
                            />
                          </div>
                          {sizesOf(sv.id).length > 1 ? (
                            <button
                              type="button"
                              aria-label={t('customerApp.newOrder.removeItem')}
                              onClick={() => setSizes((m) => ({ ...m, [sv.id]: sizesOf(sv.id).filter((_, k) => k !== idx) }))}
                              className="ca-press flex size-10 items-center justify-center rounded-[12px] bg-(--card-2) text-(--muted)"
                            >
                              <X className="size-4" />
                            </button>
                          ) : null}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          haptic(webApp, 'tap');
                          setSizes((m) => ({ ...m, [sv.id]: [...sizesOf(sv.id), { w: '', l: '' }] }));
                        }}
                        className="ca-press flex w-full items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[13.5px] font-bold text-(--accent)"
                        style={{ background: 'var(--accent-soft)' }}
                      >
                        <Plus className="size-4" />
                        {t('customerApp.newOrder.addItem')}
                      </button>
                    </div>
                  ) : (
                    <DecimalField
                      label={sv.unit === 'kg' ? t('customerApp.calc.weight') : t('customerApp.calc.count')}
                      value={counts[sv.id] ?? ''}
                      suffix={sv.unit === 'kg' ? 'kg' : t('customerApp.calc.pieces')}
                      onChange={(v) => setCounts((m) => ({ ...m, [sv.id]: v }))}
                    />
                  )}
                </Card>
              ))}
              <p className="px-1 text-[12.5px] leading-snug text-(--muted)">{t('customerApp.newOrder.itemsHint')}</p>
              {estimate > 0 ? (
                <div className="flex items-baseline justify-between gap-2 rounded-[14px] px-4 py-3" style={{ background: 'var(--accent-soft)' }}>
                  <span className="text-[14px] font-semibold">{t('customerApp.newOrder.estimate')}</span>
                  <span className="text-[20px] font-extrabold tabular-nums text-(--accent)">≈ {money(t, Math.round(estimate))}</span>
                </div>
              ) : null}
              {estimate > 0 ? <p className="px-1 text-[12px] leading-snug text-(--muted)">{t('customerApp.calc.note')}</p> : null}
            </div>
          </Reveal>
        ) : null}

        {effectiveMode ? (
          <>
            <Reveal delay={120}>
              <SectionTitle>{t(`customerApp.newOrder.placeQ.${modeKey}`)}</SectionTitle>
              {addresses.length ? (
                <div className="mb-3 space-y-2">
                  {[...addresses, { key: 'other', kind: 'other' as const, address: '', location: null }].map((a) => {
                    const on = addrKey === a.key;
                    return (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => {
                          haptic(webApp, 'select');
                          setAddrKey(a.key);
                          setAddress(a.address);
                          setPoint(a.location);
                        }}
                        className="ca-press flex w-full items-center gap-3 rounded-[14px] bg-(--card) p-3 text-left shadow-(--shadow)"
                        style={on ? { boxShadow: '0 0 0 2.5px var(--accent), var(--shadow)' } : undefined}
                      >
                        <span
                          className="flex size-10 shrink-0 items-center justify-center rounded-[12px]"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {a.kind === 'home' ? <Home className="size-5" /> : <MapPin className="size-5" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-bold">
                            {a.kind === 'home'
                              ? t('customerApp.addresses.home')
                              : a.kind === 'previous'
                                ? t('customerApp.addresses.previous')
                                : t('customerApp.addresses.other')}
                          </span>
                          {a.address ? (
                            <span className="block truncate text-[12.5px] text-(--muted)">{a.address}</span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {!addresses.length || addrKey === 'other' ? (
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
              ) : null}
            </Reveal>

            <Reveal delay={160}>
              <SectionTitle>{t(`customerApp.newOrder.whenQ.${modeKey}`)}</SectionTitle>
              <Segmented
                value={when}
                onChange={(w) => {
                  haptic(webApp, 'select');
                  setWhen(w);
                }}
                // Bo'lmaydigan kun (dam olish, bayram, ish vaqti tugagan) tugmasi
                // YO'Q — bot «Qachon?» qadami bilan bir qoida (`customerSchedule`).
                options={(['today', 'tomorrow', 'agree'] as const)
                  .filter(
                    (w) =>
                      (w !== 'today' || data.pickup?.canToday !== false) &&
                      (w !== 'tomorrow' || data.pickup?.canTomorrow !== false),
                  )
                  .map((w) => ({
                    value: w,
                    label: t(`customerApp.newOrder.when.${w}`),
                  }))}
              />
              {data.pickup?.note ? (
                <p className="mt-2 px-1 text-[13px] text-(--muted)">{data.pickup.note}</p>
              ) : null}
            </Reveal>

            <Reveal delay={200}>
              <SectionTitle>{t('customerApp.newOrder.commentQ')}</SectionTitle>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 500))}
                rows={3}
                placeholder={t('customerApp.newOrder.commentPlaceholder')}
                className="w-full resize-none rounded-[16px] bg-(--card) px-4 py-3.5 text-[15px] shadow-(--shadow) outline-none placeholder:text-(--muted)"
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
      <div className="relative overflow-hidden rounded-[14px]">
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
