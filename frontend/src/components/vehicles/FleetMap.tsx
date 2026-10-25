import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  LocateFixed,
  Maximize2,
  Minimize2,
  Play,
  ScanSearch,
} from "lucide-react";
import {
  ALERT_EVENTS,
  ROUTE_BAND_COLOR,
  ROUTE_CASING_COLOR,
  formatPlate,
  liveRoute,
  nearestRoutePoint,
  routeArrows,
  routeSegments,
  usePlaceNames,
  vehicleStatus,
  vehicleDurationText,
  vehicleMapState,
  vehiclePosition,
  type PlaybackFrame,
  type Vehicle,
  type VehicleDayHistory,
  type VehicleZone,
} from "@/modules/driver-tracking";
import { workshopIcon } from "@/components/maps/map-markers";
import { getDefaultMapCenter, safeInvalidateMapSize } from "@/lib/map-utils";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { VehicleMapLegend } from "./VehicleMapLegend";
import { readLegendOpen } from "./map-legend-store";
import {
  eventIcon,
  playheadIcon,
  routeArrowIcon,
  routeEndIcon,
  stopIcon,
  vehicleIcon,
  vehicleTooltipHtml,
} from "./vehicle-marker";

const MAX_ZOOM = 19;
/** Hudud doirasi — izohdagi (`VehicleMapLegend` → `zone`) bilan bir xil. */
const ZONE_COLOR = "#6366f1";
const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));
/** O'ynatishda bosib o'tilgan qism — yo'l rangining to'qrog'i. */
const PLAYED_COLOR = "#047857";
type LatLng = [number, number];
type RoutePoint = {
  lat: number;
  lng: number;
  recordedAt?: string;
  /** m/s */
  speed?: number | null;
};

/**
 * Mashinalar xaritasi — hamma mashina, tanlanganining kun yo'li.
 * Xarita faqat BIRINCHI yuklashda va TANLOV o'zgarganda siljiydi: 10
 * soniyalik yangilanish odam qarab turgan joyni tortib ketmasin.
 *
 * Boshqaruv — o'ng tepada BITTA ustun (to'liq ekran, butun yo'l, kuzatib
 * borish), «Qayta ko'rish» — chap tepada alohida tugma. Avval to'rt tugma
 * xaritaning ikki chetiga sochilgan edi. Mashina tanlangan bo'lsa «Butun
 * yo'l» — kun yo'li (bugun — hozirgi joy bilan), aks holda butun park.
 *
 * Yo'l TEZLIK bo'yicha bo'yaladi (`route-style.ts`), oq ramka bilan; har
 * ~1 km da yo'nalish strelkasi, chiziq ustiga borilsa «12:04 · 52 km/soat».
 * Mashina belgisi ustida — holat, joy nomi, haydovchi, batareya.
 */
export function FleetMap({
  vehicles,
  selectedId,
  route,
  speedLimitKmh = null,
  routeKey,
  stops = [],
  events = [],
  workshop,
  zones = [],
  now,
  onSelect,
  caption,
  playhead = null,
  playedCount = 0,
  onStartPlayback,
  overlay,
}: {
  vehicles: Vehicle[];
  selectedId: string | null;
  route: RoutePoint[];
  /** Tezlik chegarasi (km/soat) — yo'l qizil shundan; bo'sh — standart. */
  speedLimitKmh?: number | null;
  /** Yo'l qaysi mashina va kunniki — o'zgarsa xarita yangi yo'lga sig'adi. */
  routeKey: string | null;
  /** Tanlangan kunning to'xtashlari va joyi bor hodisalari. */
  stops?: VehicleDayHistory["stops"];
  events?: VehicleDayHistory["events"];
  workshop: { lat: number; lng: number } | null;
  /** Hududlar (geozona) — punktir doira, nomi ustiga borilganda. */
  zones?: VehicleZone[];
  now: number;
  onSelect: (id: string) => void;
  /** Xarita tepasidagi yorliq (masalan «Kecha · 23,4 km») — to'liq ekranda ham. */
  caption?: string | null;
  /** Yo'lni qayta o'ynatish: joriy kadr va bosib o'tilgan nuqtalar soni. */
  playhead?: PlaybackFrame | null;
  playedCount?: number;
  /** «Qayta ko'rish» — berilsa tugma chiqadi (yo'l bor bo'lsa). */
  onStartPlayback?: () => void;
  /** Xarita ichidagi pastki panel (o'ynatish) — to'liq ekranda ham turadi. */
  overlay?: ReactNode;
}) {
  const { t } = useTranslation();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zoneLayer = useRef<L.LayerGroup | null>(null);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  const markerLayer = useRef<L.LayerGroup | null>(null);
  const fittedAll = useRef(false);
  /** Qaysi tanlov uchun xarita allaqachon sig'dirilgan (yo'l kelgach bir marta). */
  const fittedFor = useRef<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(readLegendOpen);
  const [fullscreen, setFullscreen] = useState(false);
  const playing = Boolean(playhead);
  // «Kuzatib borish»: xarita yurayotgan mashina ortidan o'zi suriladi.
  const [follow, setFollow] = useState(false);
  const playheadLayer = useRef<L.LayerGroup | null>(null);
  // Yo'lni sig'dirish effekti panel almashganda qayta ishlamasin — ref orqali o'qiydi.
  const legendOpenRef = useRef(legendOpen);
  const placeOf = usePlaceNames(vehicles.map((v) => vehiclePosition(v)));
  useEffect(() => {
    legendOpenRef.current = legendOpen;
  }, [legendOpen]);

  useEffect(() => {
    if (!container) return;
    const map = L.map(container, {
      maxZoom: MAX_ZOOM,
      zoomControl: false,
    }).setView(getDefaultMapCenter(), 12);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: MAX_ZOOM,
    }).addTo(map);
    L.control
      .scale({ imperial: false, metric: true, position: "bottomleft" })
      .addTo(map);
    // Hududlar eng pastda — yo'l va mashina belgilari ularning ustida.
    zoneLayer.current = L.layerGroup().addTo(map);
    routeLayer.current = L.layerGroup().addTo(map);
    markerLayer.current = L.layerGroup().addTo(map);
    playheadLayer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const onResize = () => safeInvalidateMapSize(map);
    window.addEventListener("resize", onResize);
    const timer = window.setTimeout(onResize, 150);
    // Konteyner sahifa joylashgach o'z o'lchamini o'zgartiradi (sticky karta,
    // `dvh` balandlik) — oyna `resize` bo'lmaydi. Xarita eski o'lchamda
    // qolsa markaz siljib, mashina belgisi chetda qirqilardi.
    const observer = new ResizeObserver(onResize);
    observer.observe(container);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      map.remove();
      mapRef.current = null;
      fittedAll.current = false;
      fittedFor.current = null;
    };
  }, [container]);

  /** Belgilar paneli ochiq bo'lsa — chapda qo'shimcha joy (yo'l uning ostida qolmasin). */
  const fitPadding = () => ({
    paddingTopLeft: [
      legendOpenRef.current
        ? Math.min(270, container ? container.clientWidth * 0.4 : 60)
        : 60,
      60,
    ] as L.PointTuple,
    paddingBottomRight: [60, 60] as L.PointTuple,
  });

  /**
   * Tanlangan mashinaning kun yo'lini sig'diradi. `withCurrent` — hozirgi
   * joyni ham qo'shish (bugun; o'tgan kunda mashina ro'yxatda yo'q).
   */
  const fitSelection = (withCurrent: boolean): boolean => {
    const map = mapRef.current;
    if (!map || !selectedId) return false;
    const pts: LatLng[] = route.map((p) => [p.lat, p.lng]);
    const v = vehicles.find((x) => x.id === selectedId);
    const pos = v ? vehiclePosition(v) : null;
    if (pos && (withCurrent || pts.length < 2)) pts.push([pos.lat, pos.lng]);
    if (pts.length === 0) return false;
    // Panel almashganda konteyner o'lchami o'zgargan bo'lishi mumkin.
    map.invalidateSize();
    // Animatsiyasiz: nuqtaga yaqinlashish animatsiyasi tugamay yo'l kelsa,
    // u yo'lni sig'dirishni bosib ketardi.
    if (pts.length === 1)
      map.setView(pts[0], Math.max(map.getZoom(), 15), { animate: false });
    else
      map.fitBounds(L.latLngBounds(pts), {
        ...fitPadding(),
        maxZoom: 16,
        animate: false,
      });
    return true;
  };

  const fitAll = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts: LatLng[] = vehicles
      .map((v) => vehiclePosition(v))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => [p.lat, p.lng]);
    if (workshop) pts.push([workshop.lat, workshop.lng]);
    if (pts.length === 1) map.setView(pts[0], 14);
    else if (pts.length > 1)
      map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 15 });
  };

  // To'liq ekran: Esc bilan chiqiladi; o'lcham o'zgarishini ResizeObserver ushlaydi.
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  // Hududlar: punktir doira (signal emas, faqat joy chegarasi).
  useEffect(() => {
    const layer = zoneLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const z of zones) {
      L.circle([z.lat, z.lng], {
        radius: z.radiusM,
        color: ZONE_COLOR,
        weight: 1.5,
        dashArray: "6 6",
        fillColor: ZONE_COLOR,
        fillOpacity: 0.06,
      })
        .bindTooltip(
          z.isBase ? `${z.name} · ${t("vehicles.zones.base")}` : z.name,
          { direction: "top", sticky: true },
        )
        .addTo(layer);
    }
  }, [zones, container, t]);

  // Belgilar.
  useEffect(() => {
    const layer = markerLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (workshop) {
      L.marker([workshop.lat, workshop.lng], {
        icon: workshopIcon(),
        keyboard: false,
      })
        .bindTooltip(t("vehicles.mapLegend.workshop"), {
          direction: "top",
          offset: [0, -14],
        })
        .addTo(layer);
    }
    for (const v of vehicles) {
      // Tracker jim bo'lsa — haydovchi telefonidagi zaxira nuqtada, yozuvi bilan.
      const pos = vehiclePosition(v);
      if (!pos) continue;
      const selected = v.id === selectedId;
      const state = vehicleMapState(v.last, now);
      L.marker([pos.lat, pos.lng], {
        icon: vehicleIcon(
          v,
          state,
          selected,
          pos.viaPhone ? t("vehicles.viaPhoneShort") : undefined,
          // Yo'nalish o'qi — faqat yurayotganda (turganda yo'nalish ma'nosiz).
          state === "moving" ? (v.last?.course ?? null) : null,
        ),
        keyboard: false,
        zIndexOffset: selected ? 2000 : state === "moving" ? 1000 : 0,
      })
        .bindTooltip(
          vehicleTooltipHtml({
            title: v.name,
            plate: formatPlate(v.plateNumber)?.text ?? null,
            status: vehicleStatus(t, v, now).text,
            place: placeOf(pos),
            driver: v.driver
              ? t("vehicles.mapLegend.hover.driver", {
                  name: v.driver.fullName,
                })
              : null,
            battery:
              v.tracker?.batteryLevel != null
                ? t("vehicles.mapLegend.hover.battery", {
                    level: v.tracker.batteryLevel,
                  })
                : null,
          }),
          { direction: "top", offset: [0, -20], opacity: 1 },
        )
        .on("click", () => onSelect(v.id))
        .addTo(layer);
    }
    if (!fittedAll.current && vehicles.length > 0) {
      fittedAll.current = true;
      if (!selectedId) fitAll();
    }
    // Kuzatib borish — tanlangan mashina har yangilanishda markazda.
    const followed =
      follow && selectedId ? vehicles.find((x) => x.id === selectedId) : null;
    const fpos = followed ? vehiclePosition(followed) : null;
    if (fpos && mapRef.current) {
      mapRef.current.panTo([fpos.lat, fpos.lng], { animate: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    vehicles,
    selectedId,
    workshop,
    now,
    container,
    onSelect,
    t,
    follow,
    placeOf,
  ]);

  // Tanlangan mashinaning yo'li va unga yaqinlashish.
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayer.current;
    if (!map || !layer) return;
    layer.clearLayers();
    // Bugun — yo'l oxiri mashinaning hozirgi joyiga ulanadi (jonli kuzatish).
    const sel = selectedId ? vehicles.find((x) => x.id === selectedId) : null;
    const selPos = sel ? vehiclePosition(sel) : null;
    const path = liveRoute(
      route,
      selPos && !selPos.viaPhone ? selPos : null,
    ).map((p) => [p.lat, p.lng] as LatLng);
    if (selectedId && path.length > 1) {
      const live = liveRoute(route, selPos && !selPos.viaPhone ? selPos : null);
      // Oq ramka — rangli chiziq xaritadagi yo'l va binolardan ajralib tursin.
      L.polyline(path, {
        color: ROUTE_CASING_COLOR,
        weight: 9,
        opacity: 0.95,
        lineCap: "round",
        lineJoin: "round",
        interactive: false,
      }).addTo(layer);
      for (const seg of routeSegments(live, speedLimitKmh)) {
        L.polyline(seg.path, {
          color: ROUTE_BAND_COLOR[seg.band],
          weight: 5,
          opacity: 1,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(layer);
      }
      // O'ynatishda bosib o'tilgan qism — to'q, ustida.
      if (playing && playedCount > 1) {
        L.polyline(path.slice(0, playedCount), {
          color: PLAYED_COLOR,
          weight: 6,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(layer);
      }
      for (const a of routeArrows(live)) {
        L.marker([a.lat, a.lng], {
          icon: routeArrowIcon(a.bearing),
          interactive: false,
          keyboard: false,
        }).addTo(layer);
      }
      // Ko'rinmas qalin chiziq — ustiga borilganda eng yaqin nuqtaning vaqti va tezligi.
      const timed = route.filter((p) => p.recordedAt);
      if (timed.length > 0) {
        const hover = L.polyline(path, {
          color: "#000",
          weight: 18,
          opacity: 0,
        }).addTo(layer);
        hover.bindTooltip("", {
          sticky: true,
          direction: "top",
          offset: [0, -8],
        });
        hover.on("mousemove", (e: L.LeafletMouseEvent) => {
          const p = nearestRoutePoint(timed, e.latlng);
          if (!p?.recordedAt) return;
          hover.setTooltipContent(
            t("vehicles.mapLegend.routeTip", {
              time: hm(p.recordedAt),
              speed: Math.round((p.speed ?? 0) * 3.6),
            }),
          );
        });
      }
    }
    if (selectedId && route.length > 1) {
      // Yo'nalish ko'rinsin: A — boshlanish; B — tugash (faqat o'tgan kunda:
      // bugun oxirgi nuqta mashinaning o'zi).
      const first = route[0];
      const last = route[route.length - 1];
      const live = vehicles.some((x) => x.id === selectedId);
      const end = (kind: "start" | "end", p: (typeof route)[number]) =>
        L.marker([p.lat, p.lng], {
          icon: routeEndIcon(kind),
          keyboard: false,
          zIndexOffset: 500,
        })
          .bindTooltip(
            p.recordedAt
              ? t(`vehicles.mapLegend.${kind}Tip`, { time: hm(p.recordedAt) })
              : t(`vehicles.mapLegend.${kind}`),
            { direction: "top", offset: [0, -11] },
          )
          .addTo(layer);
      end("start", first);
      if (!live) end("end", last);
    }
    if (selectedId) {
      for (const st of stops) {
        // Belgi o'zi nima ekanini aytsin: vaqt, davomiylik, dvigatel.
        const tip = [
          t("vehicles.mapLegend.stopTip", {
            from: hm(st.from),
            to: hm(st.to),
            duration: vehicleDurationText(t, st.minutes),
          }),
          st.engineOn ? t("vehicles.mapLegend.engineOnTip") : null,
        ]
          .filter(Boolean)
          .join(" · ");
        L.marker([st.lat, st.lng], {
          icon: stopIcon(st.engineOn),
          keyboard: false,
        })
          .bindTooltip(tip, { direction: "top", offset: [0, -10] })
          .addTo(layer);
      }
      for (const ev of events) {
        if (ev.lat == null || ev.lng == null || !ALERT_EVENTS.has(ev.kind))
          continue;
        const label = document.createElement("span");
        label.textContent = `${t(`vehicles.event.${ev.kind}`)} · ${hm(ev.at)}`;
        L.marker([ev.lat, ev.lng], { icon: eventIcon(), keyboard: false })
          .bindTooltip(label, { direction: "top", offset: [0, -10] })
          .addTo(layer);
      }
    }
    if (!selectedId) {
      fittedFor.current = null;
      return;
    }
    const base = routeKey ?? selectedId;
    const key = `${base}:${path.length > 1 ? "route" : "point"}`;
    if (fittedFor.current === key || fittedFor.current === `${base}:route`)
      return;
    // O'tgan kunda — faqat o'sha kunning yo'li (hozirgi joy boshqa joyda bo'lishi mumkin).
    if (fitSelection(false)) fittedFor.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedId,
    route,
    routeKey,
    stops,
    events,
    vehicles,
    container,
    playedCount,
    playing,
    speedLimitKmh,
  ]);

  // O'ynatuvchi belgi — joriy kadr; ko'rinishdan chiqsa xarita unga suriladi.
  useEffect(() => {
    const map = mapRef.current;
    const layer = playheadLayer.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (!playhead) return;
    L.marker([playhead.lat, playhead.lng], {
      icon: playheadIcon(playhead.course),
      keyboard: false,
      zIndexOffset: 3000,
    }).addTo(layer);
    const ll = L.latLng(playhead.lat, playhead.lng);
    if (!map.getBounds().pad(-0.15).contains(ll))
      map.panTo(ll, { animate: true });
  }, [playhead, container]);

  const selection = Boolean(selectedId);
  const content = (
    <div
      className={cn(
        "isolate",
        fullscreen
          ? "fixed inset-0 z-[1000] bg-background"
          : "relative h-full min-h-[320px]",
      )}
    >
      {/* Sinf O'ZGARMAS — Leaflet o'z sinflarini qo'shadi. */}
      <div ref={setContainer} className="absolute inset-0 z-0" />
      {selection && onStartPlayback && route.length > 1 && !playhead ? (
        <button
          type="button"
          onClick={onStartPlayback}
          className="absolute left-3 top-3 z-[500] inline-flex h-9 items-center gap-2 rounded-full border border-border/60 bg-card pl-1.5 pr-3.5 text-sm font-medium text-foreground shadow-md transition-colors hover:bg-muted"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Play className="ml-px size-3 fill-current" />
          </span>
          {t("vehicles.playback.start")}
        </button>
      ) : null}
      {caption ? (
        <span className="pointer-events-none absolute left-1/2 top-3 z-[500] hidden -translate-x-1/2 rounded-full bg-card/95 px-3 py-1.5 text-sm font-medium shadow-md sm:block">
          {caption}
        </span>
      ) : null}
      <div className="absolute right-3 top-3 z-[500] flex flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-md">
        <MapControl
          label={
            fullscreen
              ? t("vehicles.mapLegend.exitFullscreen")
              : t("vehicles.mapLegend.fullscreen")
          }
          onClick={() => setFullscreen((v) => !v)}
        >
          {fullscreen ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )}
        </MapControl>
        <MapControl
          label={
            selection
              ? t("vehicles.mapLegend.fitRoute")
              : t("customers.map.fitAll")
          }
          onClick={() => (selection ? fitSelection(true) : fitAll())}
        >
          <ScanSearch className="size-4" />
        </MapControl>
        {selection && vehicles.some((x) => x.id === selectedId) ? (
          <MapControl
            label={t("vehicles.playback.follow")}
            active={follow}
            onClick={() => setFollow((v) => !v)}
          >
            <LocateFixed className="size-4" />
          </MapControl>
        ) : null}
      </div>
      <VehicleMapLegend
        open={legendOpen}
        onOpenChange={setLegendOpen}
        raised={Boolean(overlay)}
      />
      {overlay ? (
        <div className="absolute bottom-3 left-1/2 z-[600] w-[min(560px,calc(100%-1.5rem))] -translate-x-1/2">
          {overlay}
        </div>
      ) : null}
    </div>
  );
  // To'liq ekran — `body` ga portal: kartaning `sticky` qatlami ichida qolsa
  // yon menyu ustidan chiqa olmasdi. Konteyner almashadi va xarita qayta
  // quriladi — yo'l yana sig'diriladi.
  return fullscreen ? createPortal(content, document.body) : content;
}

/** Xarita tugmasi — o'ng tepadagi ustunda, nomi ustiga borilganda. */
function MapControl({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(
        "flex size-9 items-center justify-center border-b border-border/60 transition-colors last:border-b-0",
        active
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
