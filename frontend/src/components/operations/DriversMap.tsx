import { joinSentences, lowerFirst } from "@/modules/text/join-text";
import { useEffect, useMemo, useState } from "react";
import {
  cardTimeWindow,
  timeWindowClock,
} from "@/modules/orders/utils/time-window";
import { Link, useSearchParams } from "react-router-dom";
import { Car, MapPin, Phone, Route, X } from "lucide-react";
import {
  agoText,
  driverMapState,
  driverStopPlan,
  isCarriedToWorkshop,
  etaText,
  minutesSince,
  splitPlaceName,
  useDriverDayHistory,
  useDriversLive,
  useNearestFree,
  usePlaceNames,
  useVehicleDayHistory,
  useVehicleZones,
  vehiclePosition,
  vehicleSpeedKmh,
  vehicleStatus,
  type DispatchPoolOrder,
  type DriverMapState,
  type LiveDriver,
  type NearestFreeDrivers,
  type RouteLeg,
  type Vehicle,
} from "@/modules/driver-tracking";
import {
  FleetMap,
  type DispatchLayer,
  type MapLink,
  type MapPerson,
  type MapTarget,
} from "@/components/vehicles/FleetMap";
import {
  VEHICLE_BG,
  mapTipHtml,
  type TipTone,
} from "@/components/vehicles/vehicle-marker";
import { PlateNumber } from "@/components/vehicles/PlateNumber";
import { InfoCallout, UserAvatar } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

type LatLng = { lat: number; lng: number };
/** Tanlov: haydovchi (telefon), mashina (tracker) yoki navbatdagi buyurtma. */
type Selection = { kind: "driver" | "vehicle" | "order"; id: string } | null;
type Layer = "all" | "road" | "pool";

const DRIVER_TONE: Record<DriverMapState, TipTone> = {
  live: "live",
  stale: "warn",
  noSignal: "warn",
  idle: "idle",
};
const TONE_COLOR: Record<TipTone, string> = {
  live: "#10b981",
  idle: "#94a3b8",
  warn: "#f59e0b",
  waiting: "#0ea5e9",
  off: "#cbd5e1",
};
const DOT: Record<TipTone, string> = {
  live: "bg-emerald-500",
  idle: "bg-slate-400",
  warn: "bg-amber-500",
  waiting: "bg-sky-500",
  off: "bg-slate-300",
};
const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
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
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(
    new Date(),
  );
}

/**
 * Logistika xaritasi — DISPETCHER ish joyi. Savollari: kim qayerda va nima
 * qilyapti, kim qaysi mijozga ketyapti va qancha qoldi, kimda muammo bor,
 * navbatdagi buyurtmaga kimni yuboray.
 *
 * Xarita — «Mashinalar» bilan BITTA komponent (`FleetMap` + `dispatch`
 * qatlami): silliq siljish, kartalar, joy nomi, «● Jonli», tezlik bo'yicha
 * rangli yo'l bu yerda ham. Avval alohida eski xarita edi va u yerdagi
 * yaxshilanishlarning birortasi yo'q edi (foydalanuvchi ko'rsatgan).
 *
 * Masofa — YO'L BO'YLAB (OSRM, server keshlaydi); xizmat javob bermasa
 * to'g'ri chiziq «≈» bilan. Navbat (haydovchiga berilmagan buyurtmalar)
 * alohida tabda; tanlansa eng yaqin bo'sh haydovchilar va ularga chiziq.
 */
export function DriversMap() {
  const { t } = useTranslation();
  const { data, isLoading, dataUpdatedAt } = useDriversLive();
  const now = useNow();
  const { data: zones } = useVehicleZones();
  const [tab, setTab] = useState<"drivers" | "pool">("drivers");
  const [selection, setSelection] = useState<Selection>(null);
  // Qatlam: hech kim tanlanmaganda nimani ko'rsatish (sonli chiplar bosiladi).
  const [layer, setLayer] = useState<Layer>("all");
  const [searchParams] = useSearchParams();
  const select = (s: Selection) =>
    setSelection((cur) =>
      cur && s && cur.kind === s.kind && cur.id === s.id ? null : s,
    );

  // Faqat HAYDOVCHISI bor mashinalar: bu dispetcher xaritasi — odamlar
  // haqida. Bo'sh turgan mashina «Mashinalar» bo'limida; bu yerda u
  // belgilarni ko'paytirib, «Haydovchilar» sonini ham buzardi (10 ta
  // qator, ishdagi haydovchi esa 4 ta edi).
  const vehicles = useMemo(
    () => (data?.vehicles ?? []).filter((v) => v.tracker && v.driver),
    [data],
  );
  const pool = useMemo(() => data?.pool ?? [], [data]);
  const driverById = useMemo(
    () => new Map((data?.drivers ?? []).map((d) => [d.id, d])),
    [data],
  );
  const vehicleOfDriver = useMemo(
    () =>
      new Map(vehicles.filter((v) => v.driver).map((v) => [v.driver!.id, v])),
    [vehicles],
  );
  // «Haydovchilar» sahifasidan `?driver=<id>` — xarita o'sha odamga fokus bilan ochiladi.
  // Bir marta qo'llanadi (render paytida moslash — effektsiz): «Hammasini
  // ko'rsatish» bosilgach URL'dagi parametr fokusni qaytarmaydi.
  const deepDriver = searchParams.get("driver");
  const [appliedDeep, setAppliedDeep] = useState<string | null>(null);
  if (deepDriver && data && appliedDeep !== deepDriver) {
    const v = vehicleOfDriver.get(deepDriver);
    setAppliedDeep(deepDriver);
    setTab("drivers");
    setSelection(v ? { kind: "vehicle", id: v.id } : { kind: "driver", id: deepDriver });
  }
  useEffect(() => {
    if (!selection) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelection(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection]);

  // Trackerli mashinadagi haydovchi mashina orqali ko'rinadi — telefon nuqtasi
  // ham chizilsa bitta odam xaritada ikki joyda turardi.
  const phoneDrivers = useMemo(
    () => (data?.drivers ?? []).filter((d) => !vehicleOfDriver.has(d.id)),
    [data, vehicleOfDriver],
  );
  /** Haydovchi hozir qayerda — mashinasi bo'lsa mashinaning joyi. */
  const positionOf = (driverId: string): LatLng | null => {
    const v = vehicleOfDriver.get(driverId);
    const vp = v ? vehiclePosition(v) : null;
    if (vp) return vp;
    const d = driverById.get(driverId);
    return d?.last ? { lat: d.last.lat, lng: d.last.lng } : null;
  };

  const selDriverId =
    selection?.kind === "driver"
      ? selection.id
      : selection?.kind === "vehicle"
        ? (vehicles.find((v) => v.id === selection.id)?.driver?.id ?? null)
        : null;
  const selOrder =
    selection?.kind === "order"
      ? (pool.find((o) => o.id === selection.id) ?? null)
      : null;
  const nearest = useNearestFree(selOrder?.id ?? null);

  /**
   * KIM xaritada qoladi. Tanlov bo'lsa — FAQAT o'sha (haydovchi: o'zi va
   * mijozlari; navbatdagi buyurtma: u va eng yaqin bo'shlar). Ilgari
   * tanlovda faqat chiziqlar yashirilardi, qolgan hamma belgi joyida
   * turib tanlangan odam ular orasida ko'rinmay ketardi.
   */
  const nearestIds = new Set((nearest.data?.drivers ?? []).map((n) => n.id));
  const showDriver = (driverId: string | null | undefined): boolean => {
    if (selection?.kind === "order") return !!driverId && nearestIds.has(driverId);
    if (selection) return !!driverId && driverId === selDriverId;
    if (layer === "road") return !!driverId && !!driverById.get(driverId)?.onRoad;
    if (layer === "pool") return !!driverId && !driverById.get(driverId)?.onRoad;
    return true;
  };
  const vehiclesOnMap = vehicles.filter((v) =>
    selection?.kind === "vehicle"
      ? v.id === selection.id
      : selection || layer !== "all"
        ? showDriver(v.driver?.id)
        : true,
  );
  const driverHistory = useDriverDayHistory(
    selection?.kind === "driver" ? selection.id : null,
    todayKey(),
  );
  const vehicleHistory = useVehicleDayHistory(
    selection?.kind === "vehicle" ? selection.id : null,
    todayKey(),
  );
  const history =
    selection?.kind === "vehicle" ? vehicleHistory : driverHistory;

  const placeOf = usePlaceNames([
    ...vehicles.map((v) => vehiclePosition(v)),
    ...phoneDrivers.map((d) => d.last),
  ]);

  // ── Xarita qatlami ─────────────────────────────────────────────
  const people: MapPerson[] = phoneDrivers.flatMap((d) => {
    if (!d.last || !showDriver(d.id)) return [];
    const tone = DRIVER_TONE[driverMapState(d, now)];
    return [
      {
        id: d.id,
        lat: d.last.lat,
        lng: d.last.lng,
        initials: initials(d.fullName),
        name: d.fullName.split(/\s+/)[0] ?? d.fullName,
        tone,
        tip: mapTipHtml({
          glyph: initials(d.fullName),
          color: TONE_COLOR[tone],
          title: d.fullName,
          lines: [driverStatus(t, d, now), placeOf(d.last)],
        }),
      },
    ];
  });

  // Xaritada faqat hali BORILADIGAN mijozlar. Olingan gilamning mijozi —
  // tugagan ish: u yerdagi belgi «u yerga ketyapti» deb yolg'on aytardi va
  // ko'pincha mashina belgisining ustiga tushardi.
  const assigned = (data?.drivers ?? []).flatMap((d) =>
    d.orders.flatMap((o) =>
      !isCarriedToWorkshop(o) && o.customerLat != null && o.customerLng != null
        ? [
            {
              driver: d,
              order: o,
              to: { lat: o.customerLat, lng: o.customerLng },
            },
          ]
        : [],
    ),
  );
  // Fokusdagi haydovchining mijozlari reys tartibida raqamlanadi («1 · #216»).
  const focusDriver = selDriverId ? driverById.get(selDriverId) : undefined;
  const stopNo = new Map<string, number>();
  if (focusDriver) {
    const plan = driverStopPlan(focusDriver.orders);
    [plan.current, ...plan.next].forEach((o, i) => o && stopNo.set(o.id, i + 1));
  }
  const assignedOnMap = assigned.filter(({ driver }) =>
    selection?.kind === "order"
      ? false
      : selection
        ? driver.id === selDriverId
        : layer !== "pool" && showDriver(driver.id),
  );
  const poolOnMap = pool.filter((o) =>
    selection?.kind === "order" ? o.id === selection.id : !selection && layer !== "road",
  );
  const targets: MapTarget[] = [
    ...assignedOnMap.map(({ driver, order, to }) => ({
      id: order.id,
      ...to,
      label: stopNo.has(order.id)
        ? `${stopNo.get(order.id)}. № ${order.orderNumber}`
        : `№ ${order.orderNumber}`,
      kind: "assigned" as const,
      urgent: false,
      tip: mapTipHtml({
        glyph: "#",
        color: "#0284c7",
        title: `№ ${order.orderNumber}, ${lowerFirst(t(`driverTracking.phase.${order.phase}`))}`,
        lines: [
          order.customerName,
          driver.fullName,
          // Vaqt faqat HOZIRGI manzilga to'g'ri: qolganlariga haydovchi undan
          // keyin boradi, hozirgi joydan hisob yolg'on bo'lardi.
          order.eta && driverStopPlan(driver.orders).current?.id === order.id
            ? etaText(t, order.eta)
            : null,
        ],
      }),
    })),
    ...poolOnMap.flatMap((o) =>
      o.customerLat != null && o.customerLng != null
        ? [
            {
              id: o.id,
              lat: o.customerLat,
              lng: o.customerLng,
              label: `№ ${o.orderNumber}`,
              kind: "pool" as const,
              urgent: o.isUrgent,
              tip: mapTipHtml({
                glyph: "#",
                color: o.isUrgent ? "#dc2626" : "#f59e0b",
                title: `№ ${o.orderNumber}, ${lowerFirst(t(`driverTracking.phase.${o.phase}`))}`,
                lines: [
                  o.customerName,
                  o.scheduledAt
                    ? t("driverTracking.scheduledAt", {
                        time:
                          timeWindowClock(t, cardTimeWindow(o)) ??
                          timeFmt.format(new Date(o.scheduledAt)),
                      })
                    : null,
                ],
                badge: o.isUrgent
                  ? { text: t("driverTracking.urgent"), color: "#dc2626" }
                  : null,
              }),
            },
          ]
        : [],
    ),
  ];

  // Chiziqlar: yo'ldagi har haydovchi → mijozi (tanlanganida masofa bilan);
  // navbatdagi buyurtma tanlansa — eng yaqin bo'sh haydovchilardan unga.
  const links: MapLink[] = [];
  for (const { driver, order, to } of assignedOnMap) {
    const from = positionOf(driver.id);
    if (!from) continue;
    // Chiziq faqat HOZIRGI manzilga: qolganlari keyingi manzillar, ularga
    // bir xil chiziq «hammasiga birdan ketyapti» degan yolg'on rasm berardi.
    // Hozirgisi aniq bo'lmasa (qoidadan oldingi bir nechta «Yo'lda») —
    // avvalgidek hammasiga.
    const plan = driverStopPlan(driver.orders);
    if (!plan.ambiguous && plan.current?.id !== order.id) continue;
    const mine = driver.id === selDriverId;
    if (selection && !mine) continue;
    links.push({
      id: `a:${order.id}`,
      from,
      to,
      label: mine && order.eta ? etaText(t, order.eta) : null,
      kind: "assigned",
    });
  }
  if (selOrder?.customerLat != null && selOrder.customerLng != null) {
    for (const n of nearest.data?.drivers ?? []) {
      const from = positionOf(n.id);
      if (!from) continue;
      links.push({
        id: `s:${n.id}`,
        from,
        to: { lat: selOrder.customerLat, lng: selOrder.customerLng },
        label: etaText(t, n.eta),
        kind: "suggest",
      });
    }
  }

  const focus = (() => {
    if (!selection) return null;
    const pts: LatLng[] = [];
    if (selection.kind === "order") {
      if (selOrder?.customerLat != null && selOrder.customerLng != null)
        pts.push({ lat: selOrder.customerLat, lng: selOrder.customerLng });
      for (const n of nearest.data?.drivers ?? []) {
        const p = positionOf(n.id);
        if (p) pts.push(p);
      }
      return {
        key: `o:${selection.id}:${nearest.data ? "n" : ""}`,
        points: pts,
      };
    }
    const vehicle =
      selection.kind === "vehicle"
        ? vehicles.find((v) => v.id === selection.id)
        : null;
    const vp = vehicle ? vehiclePosition(vehicle) : null;
    const pos = vp ?? (selDriverId ? positionOf(selDriverId) : null);
    if (pos) pts.push(pos);
    for (const a of assigned) if (a.driver.id === selDriverId) pts.push(a.to);
    return { key: `${selection.kind}:${selection.id}`, points: pts };
  })();

  const dispatch: DispatchLayer = {
    people,
    targets,
    links,
    selectedPersonId: selection?.kind === "driver" ? selection.id : null,
    selectedTargetId: selection?.kind === "order" ? selection.id : null,
    focus,
    onSelectPerson: (id) => select({ kind: "driver", id }),
    onSelectTarget: (id) => {
      if (pool.some((o) => o.id === id)) {
        setTab("pool");
        select({ kind: "order", id });
        return;
      }
      const owner = assigned.find((a) => a.order.id === id)?.driver;
      if (!owner) return;
      const v = vehicleOfDriver.get(owner.id);
      setTab("drivers");
      select(
        v ? { kind: "vehicle", id: v.id } : { kind: "driver", id: owner.id },
      );
    },
  };

  // ── Sonlar ─────────────────────────────────────────────────────
  const allDrivers = data?.drivers ?? [];
  const onRoad = allDrivers.filter((d) => d.onRoad).length;
  const free = allDrivers.filter((d) => !d.onRoad && positionOf(d.id)).length;
  const noSignal =
    phoneDrivers.filter((d) => {
      const s = driverMapState(d, now);
      return s === "noSignal" || s === "stale";
    }).length +
    vehicles.filter((v) => vehicleStatus(t, v, now).attention).length;

  // Ro'yxat: yo'ldagilar → bo'shlar → joyi yo'qlar.
  const rows: (
    { kind: "vehicle"; v: Vehicle } | { kind: "driver"; d: LiveDriver }
  )[] = [
    ...vehicles.map((v) => ({ kind: "vehicle" as const, v })),
    ...phoneDrivers.map((d) => ({ kind: "driver" as const, d })),
  ]
    .filter((r) =>
      selection?.kind === "vehicle"
        ? r.kind === "vehicle" && r.v.id === selection.id
        : selection?.kind === "driver"
          ? r.kind === "driver" && r.d.id === selection.id
          : layer === "all" || showDriver(r.kind === "vehicle" ? r.v.driver?.id : r.d.id),
    )
    .sort((a, b) => rank(a) - rank(b));
  function rank(r: (typeof rows)[number]) {
    const driverId = r.kind === "vehicle" ? r.v.driver?.id : r.d.id;
    const d = driverId ? driverById.get(driverId) : null;
    if (d?.onRoad) return 0;
    if (r.kind === "vehicle" ? vehiclePosition(r.v) : r.d.last) return 1;
    return 2;
  }

  const focusName =
    selection?.kind === "order"
      ? selOrder
        ? `№ ${selOrder.orderNumber}, ${selOrder.customerName}`
        : null
      : selection?.kind === "vehicle"
        ? (focusDriver?.fullName ?? vehicles.find((v) => v.id === selection.id)?.name ?? null)
        : (focusDriver?.fullName ?? null);

  return (
    <div className="space-y-3">
      <Card className="gap-0 overflow-hidden p-0 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3">
          <CountChip
            tone="off"
            label={t("driverTracking.layerAll")}
            active={!selection && layer === "all"}
            onClick={() => {
              setSelection(null);
              setLayer("all");
            }}
          />
          <CountChip
            tone="live"
            label={t("driverTracking.onRoad")}
            value={onRoad}
            active={!selection && layer === "road"}
            onClick={() => {
              setSelection(null);
              setLayer("road");
              setTab("drivers");
            }}
          />
          <CountChip
            tone="idle"
            label={t("driverTracking.free")}
            value={free}
            active={!selection && layer === "pool" && tab === "drivers"}
            onClick={() => {
              setSelection(null);
              setLayer("pool");
              setTab("drivers");
            }}
          />
          <CountChip
            tone={pool.length > 0 ? "waiting" : "off"}
            label={t("driverTracking.queued")}
            value={pool.length}
            active={!selection && layer === "pool" && tab === "pool"}
            onClick={() => {
              setSelection(null);
              setLayer("pool");
              setTab("pool");
            }}
          />
          {noSignal > 0 ? (
            <CountChip
              tone="warn"
              label={t("driverTracking.noSignal")}
              value={noSignal}
            />
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto h-8"
            asChild
          >
            <Link to="/vehicles">
              <Car className="size-3.5" />
              {t("vehicles.manage")}
            </Link>
          </Button>
        </div>

        <div className="grid lg:grid-cols-[1fr_360px]">
          <div className="h-[62vh] min-h-[420px] p-1.5">
            <div className="relative h-full overflow-hidden rounded-lg ring-1 ring-border/70">
              {focusName ? (
                <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-3">
                  <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-3.5 pr-1 text-sm shadow-[var(--shadow-card)]">
                    <span className="truncate">
                      {t("driverTracking.focusOnly", { name: focusName })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelection(null)}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium hover:bg-muted/70"
                    >
                      <X className="size-3.5" />
                      {t("driverTracking.showAll")}
                    </button>
                  </div>
                </div>
              ) : null}
              <FleetMap
                vehicles={vehiclesOnMap}
                selectedId={
                  selection?.kind === "vehicle" || selection?.kind === "driver"
                    ? selection.id
                    : null
                }
                route={history.data?.points ?? []}
                routeKey={
                  selection ? `${selection.kind}:${selection.id}` : null
                }
                workshop={data?.company.location ?? null}
                zones={zones?.zones}
                now={dataUpdatedAt || now}
                onSelect={(id) => {
                  setTab("drivers");
                  select({ kind: "vehicle", id });
                }}
                liveUpdatedAt={dataUpdatedAt || undefined}
                dispatch={dispatch}
              />
            </div>
          </div>

          <div className="flex min-h-0 flex-col border-t border-border/60 lg:max-h-[calc(62vh+0.75rem)] lg:border-l lg:border-t-0">
            <div className="flex gap-1 border-b border-border/60 p-2">
              {(["drivers", "pool"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={cn(
                    "flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    tab === k
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {k === "drivers"
                    ? t("driverTracking.tabDrivers")
                    : t("driverTracking.tabPool")}
                  <span className="ml-1.5 tabular-nums opacity-70">
                    {k === "drivers" ? rows.length : pool.length}
                  </span>
                </button>
              ))}
            </div>
            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
              {isLoading ? null : tab === "drivers" ? (
                rows.length === 0 ? (
                  <li className="px-2 py-6 text-center text-sm text-muted-foreground">
                    {t("driverTracking.noDrivers")}
                  </li>
                ) : (
                  rows.map((r) =>
                    r.kind === "vehicle" ? (
                      <MoverCard
                        key={`v:${r.v.id}`}
                        kind="vehicle"
                        vehicle={r.v}
                        driver={
                          r.v.driver
                            ? (driverById.get(r.v.driver.id) ?? null)
                            : null
                        }
                        place={placeOf(vehiclePosition(r.v))}
                        now={now}
                        selected={
                          selection?.kind === "vehicle" &&
                          selection.id === r.v.id
                        }
                        distanceKm={
                          selection?.kind === "vehicle" &&
                          selection.id === r.v.id
                            ? (vehicleHistory.data?.distanceKm ?? null)
                            : null
                        }
                        onSelect={() => select({ kind: "vehicle", id: r.v.id })}
                      />
                    ) : (
                      <MoverCard
                        key={`d:${r.d.id}`}
                        kind="driver"
                        vehicle={null}
                        driver={r.d}
                        place={placeOf(r.d.last)}
                        now={now}
                        selected={
                          selection?.kind === "driver" &&
                          selection.id === r.d.id
                        }
                        distanceKm={
                          selection?.kind === "driver" &&
                          selection.id === r.d.id
                            ? (driverHistory.data?.distanceKm ?? null)
                            : null
                        }
                        onSelect={() => select({ kind: "driver", id: r.d.id })}
                      />
                    ),
                  )
                )
              ) : pool.length === 0 ? (
                <li className="px-2 py-6 text-center text-sm text-muted-foreground">
                  {t("driverTracking.poolEmpty")}
                </li>
              ) : (
                pool.map((o) => (
                  <PoolCard
                    key={o.id}
                    order={o}
                    selected={selOrder?.id === o.id}
                    nearest={selOrder?.id === o.id ? nearest : null}
                    onSelect={() => select({ kind: "order", id: o.id })}
                  />
                ))
              )}
            </ul>
          </div>
        </div>
      </Card>

      {noSignal > 0 ? (
        <InfoCallout tone="warning">
          {t("driverTracking.noSignalHint")}
        </InfoCallout>
      ) : null}
    </div>
  );
}

type T = (key: string, params?: Record<string, string | number>) => string;

function driverStatus(t: T, d: LiveDriver, now: number): string {
  const state = driverMapState(d, now);
  const ago = d.last ? minutesSince(d.last.recordedAt, now) : 0;
  if (!d.onRoad) return t("driverTracking.freeStatus");
  return state === "live"
    ? t("driverTracking.state.live", { count: ago })
    : state === "stale"
      ? t("driverTracking.state.stale", { count: ago })
      : state === "noSignal"
        ? t("driverTracking.state.noSignal")
        : t("driverTracking.state.idle");
}

function CountChip({
  tone,
  label,
  value,
  active,
  onClick,
}: {
  tone: TipTone;
  label: string;
  value?: number;
  /** Shu qatlam hozir ko'rsatilmoqda. */
  active?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
        active
          ? "border-foreground/80 bg-foreground text-background"
          : "border-border/70",
        onClick && !active && "transition-colors hover:bg-muted",
      )}
      {...(onClick ? { "aria-pressed": !!active } : {})}
    >
      {value !== undefined ? <span className={cn("size-2 rounded-full", DOT[tone])} /> : null}
      <span className={active ? "" : "text-muted-foreground"}>{label}</span>
      {value !== undefined ? <span className="font-semibold tabular-nums">{value}</span> : null}
    </Tag>
  );
}

/** Mashina (tracker) yoki telefondagi haydovchi — bitta karta shakli. */
function MoverCard({
  kind,
  vehicle,
  driver,
  place,
  now,
  selected,
  distanceKm,
  onSelect,
}: {
  kind: "vehicle" | "driver";
  vehicle: Vehicle | null;
  driver: LiveDriver | null;
  place: string | null;
  now: number;
  selected: boolean;
  distanceKm: number | null;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const vs = vehicle ? vehicleStatus(t, vehicle, now) : null;
  const tone: TipTone = vs
    ? vs.attention
      ? "warn"
      : vs.state === "moving"
        ? "live"
        : vs.state === "none"
          ? "waiting"
          : "idle"
    : driver
      ? driver.onRoad
        ? DRIVER_TONE[driverMapState(driver, now)]
        : "idle"
      : "off";
  const status = vs
    ? vs.state === "moving" && vehicle?.last
      ? `${vs.short}, ${vehicleSpeedKmh(vehicle.last)} ${t("vehicles.kmh")}`
      : vs.short
    : driver
      ? driverStatus(t, driver, now)
      : "";
  const title = vehicle ? vehicle.name : (driver?.fullName ?? "");
  const phone = driver?.phone ?? vehicle?.driver?.phone ?? null;
  const placeParts = splitPlaceName(place);
  const orders = driver?.orders ?? [];
  const plan = driverStopPlan(orders);

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === "Enter" ? onSelect() : undefined)}
        className={cn(
          "cursor-pointer rounded-xl border p-3 transition-colors",
          selected
            ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20"
            : "border-border/70 hover:bg-muted/40",
        )}
      >
        <div className="flex items-start gap-3">
          {kind === "vehicle" && vehicle ? (
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full text-white",
                VEHICLE_BG[vs!.state],
              )}
            >
              <Car className="size-4" />
            </span>
          ) : (
            <UserAvatar
              fullName={title}
              avatarUrl={driver?.avatarUrl}
              className="size-9"
              fallbackClassName="bg-primary/10 text-xs font-semibold text-primary"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="min-w-0 truncate text-sm font-semibold"
                title={title}
              >
                {title}
              </span>
              {vehicle ? <PlateNumber value={vehicle.plateNumber} /> : null}
              {phone ? (
                <a
                  href={`tel:${phone}`}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={t("driverTracking.call")}
                  title={t("driverTracking.call")}
                  className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Phone className="size-3.5" />
                </a>
              ) : null}
            </div>
            {kind === "vehicle" && vehicle?.driver ? (
              <p className="truncate text-xs text-muted-foreground">
                {vehicle.driver.fullName}
              </p>
            ) : kind === "vehicle" && vehicle ? (
              // Haydovchisiz mashina — yashirilmaydi; yurib turgan bo'lsa bu
              // nazorat signali: kim haydayotgani tizimda yo'q.
              <p
                className={cn(
                  "truncate text-xs",
                  vs?.state === "moving"
                    ? "font-medium text-amber-700 dark:text-amber-500"
                    : "text-muted-foreground",
                )}
              >
                {t("driverTracking.noDriver")}
              </p>
            ) : null}
            <p
              className={cn(
                "mt-1 flex items-center gap-1.5 text-xs font-medium",
                tone === "warn"
                  ? "text-amber-700 dark:text-amber-500"
                  : "text-foreground/80",
              )}
            >
              <span
                className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])}
              />
              <span className="truncate">{status}</span>
            </p>
            {placeParts ? (
              <p
                className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
                title={place ?? undefined}
              >
                <MapPin className="size-3 shrink-0" />
                <span className="truncate">
                  {placeParts.primary}
                  {placeParts.secondary ? `, ${placeParts.secondary}` : ""}
                </span>
              </p>
            ) : null}
          </div>
        </div>

        {orders.length > 0 ? (
          <div className="mt-2.5 space-y-1.5">
            {plan.ambiguous ? (
              <>
                <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
                  {t("driverTracking.etaIndependentHint")}
                </p>
                {orders.map((o) => (
                  <OrderLine
                    key={o.id}
                    to={`/orders/${o.id}`}
                    number={o.orderNumber}
                    phase={o.phase}
                    customer={o.customerName}
                    eta={o.eta ?? null}
                  />
                ))}
              </>
            ) : (
              <>
                {plan.current ? (
                  <OrderLine
                    to={`/orders/${plan.current.id}`}
                    lead={t(
                      plan.atCustomer
                        ? "driverTracking.stopAtCustomer"
                        : "driverTracking.stopHeading",
                    )}
                    number={plan.current.orderNumber}
                    phase={plan.current.phase}
                    customer={plan.current.customerName}
                    // Eshikda turgan bo'lsa «qancha qoldi» ma'nosiz.
                    eta={plan.atCustomer ? null : (plan.current.eta ?? null)}
                  />
                ) : null}
                {plan.next.length > 0 ? (
                  <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
                    {t(
                      plan.current
                        ? "driverTracking.stopNext"
                        : "driverTracking.stopInVan",
                      {
                        orders: plan.next
                          .map((o) => `№ ${o.orderNumber}`)
                          .join(", "),
                      },
                    )}
                  </p>
                ) : null}
                {plan.carrying.length > 0 ? (
                  <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
                    {t("driverTracking.stopCarrying", {
                      orders: plan.carrying
                        .map((o) => `№ ${o.orderNumber}`)
                        .join(", "),
                    })}
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {selected && distanceKm != null && distanceKm > 0 ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Route className="size-3.5" />
            {t("driverTracking.todayDistance", {
              km: String(distanceKm).replace(".", ","),
            })}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** Haydovchidagi buyurtma — raqam, bosqich, mijoz va mijozgacha yo'l. */
function OrderLine({
  to,
  lead,
  number,
  phase,
  customer,
  eta,
}: {
  to: string;
  /** «Hozir» / «Mijoz oldida» — haydovchi shu buyurtma bilan band. */
  lead?: string;
  number: number;
  phase: "pickup" | "delivery";
  customer: string | null;
  eta: RouteLeg | null;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      onClick={(e) => e.stopPropagation()}
      title={t("driverTracking.openOrder")}
      className="flex items-center gap-2 rounded-lg bg-sky-500/[0.07] px-2.5 py-1.5 text-xs transition-colors hover:bg-sky-500/15"
    >
      {lead ? (
        <span className="shrink-0 font-medium text-muted-foreground">
          {lead}:
        </span>
      ) : null}
      <span className="font-bold text-sky-700 dark:text-sky-400">
        № {number}
      </span>
      <span className="min-w-0 truncate text-foreground/80">
        {t(`driverTracking.phase.${phase}`)}
        {customer ? `: ${customer}` : ""}
      </span>
      {eta ? (
        <span
          className="ml-auto shrink-0 rounded-full bg-background px-2 py-0.5 font-semibold tabular-nums text-sky-700 shadow-sm dark:text-sky-400"
          title={
            eta.approx
              ? t("driverTracking.etaApproxHint")
              : t("driverTracking.toCustomer")
          }
        >
          {etaText(t, eta)}
        </span>
      ) : null}
    </Link>
  );
}

/** Navbatdagi buyurtma — tanlansa eng yaqin bo'sh haydovchilar. */
/**
 * Bo'sh haydovchi ostidagi qator: yuki va joy yoshi. «Bo'sh» deb chiqqan
 * odamning navbatida buyurtmalar bo'lishi mumkin, joyi esa eski bo'lsa
 * yonidagi daqiqa taxmin — ikkalasi ham dispetcherga aytiladi.
 */
function nearestMeta(t: T, n: NearestFreeDrivers["drivers"][number]): string {
  const parts: string[] = [];
  if (n.queued) parts.push(t("driverTracking.nearestQueued", { count: n.queued }));
  if (n.stale && n.fixAt) {
    parts.push(
      t("driverTracking.nearestStale", {
        ago: agoText(t, minutesSince(n.fixAt, Date.now())),
      }),
    );
  }
  return joinSentences(parts);
}

function PoolCard({
  order,
  selected,
  nearest,
  onSelect,
}: {
  order: DispatchPoolOrder;
  selected: boolean;
  nearest: ReturnType<typeof useNearestFree> | null;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const noPlace = order.customerLat == null || order.customerLng == null;
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === "Enter" ? onSelect() : undefined)}
        className={cn(
          "cursor-pointer rounded-xl border p-3 transition-colors",
          selected
            ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20"
            : "border-border/70 hover:bg-muted/40",
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            to={`/orders/${order.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-sm font-bold hover:underline"
          >
            № {order.orderNumber}
          </Link>
          <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-500">
            {t(`driverTracking.phase.${order.phase}`)}
          </span>
          {order.isUrgent ? (
            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
              {t("driverTracking.urgent")}
            </span>
          ) : null}
          {order.scheduledAt ? (
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">
              {t("driverTracking.scheduledAt", {
                time:
                  timeWindowClock(t, cardTimeWindow(order)) ??
                  timeFmt.format(new Date(order.scheduledAt)),
              })}
            </span>
          ) : null}
        </div>
        {order.customerName ? (
          <p className="mt-1 truncate text-sm">{order.customerName}</p>
        ) : null}
        <p
          className={cn(
            "mt-0.5 flex min-w-0 items-center gap-1 text-xs",
            noPlace
              ? "text-amber-700 dark:text-amber-500"
              : "text-muted-foreground",
          )}
        >
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">
            {noPlace ? t("driverTracking.noLocation") : (order.address ?? "—")}
          </span>
        </p>

        {selected && !noPlace ? (
          <div className="mt-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] p-2">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              {t("driverTracking.nearestTitle")}
            </p>
            {nearest?.isLoading ? (
              <p className="text-xs text-muted-foreground">
                {t("driverTracking.nearestLoading")}
              </p>
            ) : (nearest?.data?.drivers ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("driverTracking.nearestNone")}
              </p>
            ) : (
              <ol className="space-y-1">
                {nearest!.data!.drivers.map((n, i) => (
                  <li key={n.id} className="flex items-center gap-2 text-xs">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {n.fullName}
                      </span>
                      {nearestMeta(t, n) ? (
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {nearestMeta(t, n)}
                        </span>
                      ) : null}
                    </span>
                    {n.vehicle ? (
                      <PlateNumber value={n.vehicle.plateNumber} />
                    ) : null}
                    <span className="ml-auto shrink-0 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {etaText(t, n.eta)}
                    </span>
                    <a
                      href={`tel:${n.phone}`}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={t("driverTracking.call")}
                      className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Phone className="size-3" />
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
}
