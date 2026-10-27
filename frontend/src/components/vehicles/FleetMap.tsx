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
  overspeedText,
  routeArrows,
  routeSegments,
  speedBand,
  splitPlaceName,
  usePlaceNames,
  vehicleSpeedKmh,
  vehicleStatus,
  vehicleDurationText,
  vehicleMapState,
  spreadOffsets,
  vehiclePosition,
  resolveMapLegendKind,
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
  MAP_TIP,
  linkLabelIcon,
  mapTipHtml,
  orderPinIcon,
  personIcon,
  type TipTone,
  routeArrowIcon,
  routeEndIcon,
  stopIcon,
  vehicleIcon,
  vehicleTooltipHtml,
} from "./vehicle-marker";

const MAX_ZOOM = 19;
/** Hudud doirasi — izohdagi (`VehicleMapLegend` → `zone`) bilan bir xil. */
const ZONE_COLOR = "#6366f1";
const glyph = (path: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const ZONE_GLYPH = glyph(
  '<circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/>',
);
const HOME_GLYPH = glyph(
  '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>',
);
const CLOCK_GLYPH = glyph(
  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
);
const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));
/** O'ynatishda bosib o'tilgan qism — yo'l rangining to'qrog'i. */
const PLAYED_COLOR = "#047857";
type LatLng = [number, number];
/** Belgi yangi joyga shuncha vaqtda siljiydi (yangilanish 10 s da bir). */
const GLIDE_MS = 1200;
/** Bundan uzoq sakrash siljitilmaydi — to'g'ri chiziq yo'l bo'ylab emas, binolar ustidan o'tardi. */
const GLIDE_MAX_M = 3000;
/** Raqam yozuvi shu masshtabdan boshlab (tanlangan mashinada doim). */
const LABEL_MIN_ZOOM = 11;

type MarkerEntry = {
  marker: L.Marker;
  iconKey: string;
  frame: number | null;
  onClick: () => void;
};

/** Belgini yangi joyga silliq siljitadi (ease-out). */
function glideMarker(entry: MarkerEntry, to: L.LatLng) {
  const from = entry.marker.getLatLng();
  if (from.equals(to)) return;
  if (entry.frame != null) cancelAnimationFrame(entry.frame);
  if (from.distanceTo(to) > GLIDE_MAX_M) {
    entry.marker.setLatLng(to);
    return;
  }
  const start = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - start) / GLIDE_MS);
    const e = 1 - (1 - k) ** 3;
    entry.marker.setLatLng([
      from.lat + (to.lat - from.lat) * e,
      from.lng + (to.lng - from.lng) * e,
    ]);
    entry.frame = k < 1 ? requestAnimationFrame(step) : null;
  };
  entry.frame = requestAnimationFrame(step);
}
/** Telefondan kuzatiladigan haydovchi (mashinasiz) — logistika xaritasi. */
export type MapPerson = {
  id: string;
  lat: number;
  lng: number;
  initials: string;
  name: string;
  tone: TipTone;
  /** Kartasi (`vehicleTooltipHtml` / `mapTipHtml`). */
  tip: string;
};
/** Buyurtma belgisi — mijoz joyi. */
export type MapTarget = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  /**
   * `assigned`/`pool` — rahbar logistikasi (kimda / navbatda).
   * `pickup`/`delivery` — haydovchi o‘z xaritası (olish / berish).
   */
  kind: "assigned" | "pool" | "pickup" | "delivery";
  urgent: boolean;
  tip: string;
};
/** Ikki nuqtani bog'lovchi punktir — haydovchi → mijoz, o'rtasida masofa. */
export type MapLink = {
  id: string;
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  label: string | null;
  kind: "assigned" | "suggest";
};
/**
 * Logistika qatlami (`DriversMap`): «Mashinalar» xaritasining HAMMA
 * imkoniyati (silliq siljish, kartalar, joy nomi, jonli belgi) shu yerda
 * ham ishlasin — ikkinchi xarita yozilmasin.
 */
export type DispatchLayer = {
  people: MapPerson[];
  targets: MapTarget[];
  links: MapLink[];
  selectedPersonId: string | null;
  selectedTargetId: string | null;
  /** Tanlov o'zgarganda xarita shu nuqtalarga sig'adi (kalit o'zgarganda bir marta). */
  focus: { key: string; points: { lat: number; lng: number }[] } | null;
  onSelectPerson: (id: string) => void;
  onSelectTarget: (id: string) => void;
  /**
   * Belgilar izohi: `ops` — tayinlangan/navbatda (rahbar);
   * `driver` — olish/berish (haydovchi o‘z vazifasi).
   */
  orderLegend?: "ops" | "driver";
};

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
  liveUpdatedAt,
  dispatch,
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
  /** Ma'lumot oxirgi marta qachon kelgan — berilsa chap tepada «● Jonli · 4 soniya oldin». */
  liveUpdatedAt?: number;
  /** Logistika qatlami — haydovchilar, buyurtmalar, bog'lovchi chiziqlar. */
  dispatch?: DispatchLayer;
}) {
  const { t } = useTranslation();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zoneLayer = useRef<L.LayerGroup | null>(null);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  const markerLayer = useRef<L.LayerGroup | null>(null);
  const workshopLayer = useRef<L.LayerGroup | null>(null);
  const vehicleMarkers = useRef(new Map<string, MarkerEntry>());
  const personMarkers = useRef(new Map<string, MarkerEntry>());
  const dispatchLayer = useRef<L.LayerGroup | null>(null);
  const [zoom, setZoom] = useState(12);
  const fittedAll = useRef(false);
  /** Qaysi tanlov uchun xarita allaqachon sig'dirilgan (yo'l kelgach bir marta). */
  const fittedFor = useRef<string | null>(null);
  const legendKind = resolveMapLegendKind(
    Boolean(dispatch),
    dispatch?.orderLegend ?? null,
  );
  const [legendOpen, setLegendOpen] = useState(() =>
    readLegendOpen(legendKind),
  );
  const [fullscreen, setFullscreen] = useState(false);
  const playing = Boolean(playhead);
  // «Kuzatib borish»: xarita yurayotgan mashina ortidan o'zi suriladi.
  const [follow, setFollow] = useState(false);
  const playheadLayer = useRef<L.LayerGroup | null>(null);
  // Yo'lni sig'dirish effekti panel almashganda qayta ishlamasin — ref orqali o'qiydi.
  const legendOpenRef = useRef(legendOpen);
  // Joy nomlari: mashinalar, to'xtashlar va hodisalar (kartalarda «qayerda»).
  const placeOf = usePlaceNames([
    ...vehicles.map((v) => vehiclePosition(v)),
    ...stops,
    ...events.map((e) =>
      e.lat != null && e.lng != null ? { lat: e.lat, lng: e.lng } : null,
    ),
  ]);
  // Pin tanlanganda «Belgilar» yopilsin — pastki varaq bilan urushmasin.
  useEffect(() => {
    if (dispatch?.selectedTargetId) setLegendOpen(false);
  }, [dispatch?.selectedTargetId]);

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
    dispatchLayer.current = L.layerGroup().addTo(map);
    workshopLayer.current = L.layerGroup().addTo(map);
    markerLayer.current = L.layerGroup().addTo(map);
    map.on("zoomend", () => setZoom(map.getZoom()));
    playheadLayer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const markers = vehicleMarkers.current;
    const people = personMarkers.current;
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
      for (const entry of markers.values()) {
        if (entry.frame != null) cancelAnimationFrame(entry.frame);
      }
      markers.clear();
      for (const entry of people.values()) {
        if (entry.frame != null) cancelAnimationFrame(entry.frame);
      }
      people.clear();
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
    for (const p of dispatch?.people ?? []) pts.push([p.lat, p.lng]);
    for (const o of dispatch?.targets ?? []) pts.push([o.lat, o.lng]);
    // Sex faqat mashina yo'q bo'lsa: sex boshqa shaharda bo'lsa, xarita butun
    // mamlakatga sig'dirilib, mashinalar nuqtaga aylanib qolardi.
    if (pts.length === 0 && workshop) pts.push([workshop.lat, workshop.lng]);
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
          mapTipHtml({
            glyph: ZONE_GLYPH,
            color: ZONE_COLOR,
            title: z.name,
            lines: [z.isBase ? t("vehicles.zones.base") : null],
          }),
          { ...MAP_TIP, sticky: true },
        )
        .addTo(layer);
    }
  }, [zones, container, t]);

  // Sex belgisi — alohida qatlam (mashina belgilari har yangilanishda qayta chizilmaydi).
  useEffect(() => {
    const layer = workshopLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!workshop) return;
    L.marker([workshop.lat, workshop.lng], {
      icon: workshopIcon(),
      keyboard: false,
    })
      .bindTooltip(
        mapTipHtml({
          glyph: HOME_GLYPH,
          color: "#e11d48",
          title: t("vehicles.mapLegend.workshop"),
        }),
        { ...MAP_TIP, offset: [0, -14] },
      )
      .addTo(layer);
  }, [workshop, container, t]);

  // Mashina belgilari — BIR MARTA yaratiladi va keyin SILJITILADI. Avval har
  // 10 soniyada hammasi o'chirib qayta chizilardi: belgi bir joydan boshqasiga
  // sakrar, kichik masshtabda esa harakat umuman sezilmasdi va xarita «qotib
  // turibdi» bo'lib ko'rinardi (foydalanuvchi ko'rsatgan).
  useEffect(() => {
    const layer = markerLayer.current;
    if (!layer) return;
    const seen = new Set<string>();
    for (const v of vehicles) {
      // Tracker jim bo'lsa — haydovchi telefonidagi zaxira nuqtada, yozuvi bilan.
      const pos = vehiclePosition(v);
      if (!pos) continue;
      seen.add(v.id);
      const selected = v.id === selectedId;
      const state = vehicleMapState(v.last, now);
      const course = state === "moving" ? (v.last?.course ?? null) : null;
      const note = pos.viaPhone ? t("vehicles.viaPhoneShort") : undefined;
      // Kichik masshtabda raqam yozilmaydi — yonma-yon mashinalar ustma-ust tushardi.
      const label = selected || zoom >= LABEL_MIN_ZOOM;
      const iconKey = `${state}|${selected}|${note ?? ""}|${course == null ? "" : Math.round(course / 10)}|${label}|${v.plateNumber}|${v.name}`;
      const st = vehicleStatus(t, v, now);
      const tip = vehicleTooltipHtml({
        title: v.name,
        plate: formatPlate(v.plateNumber)?.text ?? null,
        status:
          st.state === "moving" && v.last
            ? `${st.short} · ${vehicleSpeedKmh(v.last)} ${t("vehicles.kmh")}`
            : st.short,
        tone: st.attention
          ? "warn"
          : st.state === "moving"
            ? "live"
            : st.state === "none"
              ? "waiting"
              : st.state === "noTracker"
                ? "off"
                : "idle",
        place: splitPlaceName(placeOf(pos)),
        driver: v.driver?.fullName ?? null,
        batteryLevel: v.tracker?.batteryLevel ?? null,
        batteryLabel:
          v.tracker?.batteryLevel != null
            ? t("vehicles.mapLegend.hover.battery", {
                level: v.tracker.batteryLevel,
              })
            : null,
      });
      const z = selected ? 2000 : state === "moving" ? 1000 : 0;
      const existing = vehicleMarkers.current.get(v.id);
      if (existing) {
        if (existing.iconKey !== iconKey) {
          existing.marker.setIcon(
            vehicleIcon(v, state, selected, note, course, label),
          );
          existing.iconKey = iconKey;
        }
        existing.marker.setZIndexOffset(z);
        existing.marker.setTooltipContent(tip);
        glideMarker(existing, L.latLng(pos.lat, pos.lng));
        existing.onClick = () => onSelect(v.id);
      } else {
        const entry: MarkerEntry = {
          marker: L.marker([pos.lat, pos.lng], {
            icon: vehicleIcon(v, state, selected, note, course, label),
            keyboard: false,
            zIndexOffset: z,
          }),
          iconKey,
          frame: null,
          onClick: () => onSelect(v.id),
        };
        entry.marker
          .bindTooltip(tip, {
            direction: "top",
            offset: [0, -22],
            opacity: 1,
            className: "vehicle-tip",
          })
          .on("click", () => entry.onClick())
          .addTo(layer);
        vehicleMarkers.current.set(v.id, entry);
      }
    }
    for (const [id, entry] of vehicleMarkers.current) {
      if (seen.has(id)) continue;
      if (entry.frame != null) cancelAnimationFrame(entry.frame);
      entry.marker.remove();
      vehicleMarkers.current.delete(id);
    }
    // Kuzatib borish — tanlangan mashina har yangilanishda markazda.
    const followed =
      follow && selectedId ? vehicles.find((x) => x.id === selectedId) : null;
    const fpos = followed ? vehiclePosition(followed) : null;
    if (fpos && mapRef.current) {
      mapRef.current.panTo([fpos.lat, fpos.lng], {
        animate: true,
        duration: GLIDE_MS / 1000,
      });
    }
  }, [
    vehicles,
    selectedId,
    now,
    container,
    onSelect,
    t,
    follow,
    placeOf,
    zoom,
  ]);

  // Telefondagi haydovchilar — mashina belgilari kabi DOIMIY va silliq siljiydi.
  useEffect(() => {
    const layer = markerLayer.current;
    if (!layer) return;
    const seen = new Set<string>();
    for (const p of dispatch?.people ?? []) {
      seen.add(p.id);
      const selected = p.id === dispatch?.selectedPersonId;
      const label = selected || zoom >= LABEL_MIN_ZOOM;
      const iconKey = `${p.tone}|${selected}|${label}|${p.initials}|${p.name}`;
      const z = selected ? 2000 : p.tone === "live" ? 900 : 0;
      const existing = personMarkers.current.get(p.id);
      if (existing) {
        if (existing.iconKey !== iconKey) {
          existing.marker.setIcon(
            personIcon(p.initials, p.name, p.tone, selected, label),
          );
          existing.iconKey = iconKey;
        }
        existing.marker.setZIndexOffset(z);
        existing.marker.setTooltipContent(p.tip);
        glideMarker(existing, L.latLng(p.lat, p.lng));
        existing.onClick = () => dispatch?.onSelectPerson(p.id);
      } else {
        const entry: MarkerEntry = {
          marker: L.marker([p.lat, p.lng], {
            icon: personIcon(p.initials, p.name, p.tone, selected, label),
            keyboard: false,
            zIndexOffset: z,
          }),
          iconKey,
          frame: null,
          onClick: () => dispatch?.onSelectPerson(p.id),
        };
        entry.marker
          .bindTooltip(p.tip, {
            ...MAP_TIP,
            offset: [0, -20],
            className: "vehicle-tip",
          })
          .on("click", () => entry.onClick())
          .addTo(layer);
        personMarkers.current.set(p.id, entry);
      }
    }
    for (const [id, entry] of personMarkers.current) {
      if (seen.has(id)) continue;
      if (entry.frame != null) cancelAnimationFrame(entry.frame);
      entry.marker.remove();
      personMarkers.current.delete(id);
    }
  }, [dispatch, zoom, container]);

  // Ustma-ust tushgan mashina va haydovchi belgilari doira bo'ylab yoyiladi
  // (`spreadOffsets`) — faqat KO'RINISH, joy o'zgarmaydi. CSS `translate`
  // Leaflet'ning `transform` iga qo'shiladi, silliq siljish ham buzilmaydi.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const points: { id: string; x: number; y: number; el: HTMLElement | undefined }[] = [];
    for (const v of vehicles) {
      const pos = vehiclePosition(v);
      const el = vehicleMarkers.current.get(v.id)?.marker.getElement();
      if (!pos || !el) continue;
      const pt = map.latLngToLayerPoint([pos.lat, pos.lng]);
      points.push({ id: `v:${v.id}`, x: pt.x, y: pt.y, el });
    }
    for (const p of dispatch?.people ?? []) {
      const el = personMarkers.current.get(p.id)?.marker.getElement();
      if (!el) continue;
      const pt = map.latLngToLayerPoint([p.lat, p.lng]);
      points.push({ id: `p:${p.id}`, x: pt.x, y: pt.y, el });
    }
    // Belgi ostida ism yorlig'i bor (~60 px) — oraliq shunga yetsin.
    const offsets = spreadOffsets(points, zoom >= LABEL_MIN_ZOOM ? 64 : 36);
    for (const p of points) {
      const o = offsets.get(p.id);
      if (p.el) p.el.style.translate = o && (o.dx || o.dy) ? `${o.dx}px ${o.dy}px` : "";
    }
  }, [vehicles, dispatch, zoom, container]);

  // Buyurtma belgilari va bog'lovchi chiziqlar (kam o'zgaradi — qayta chiziladi).
  useEffect(() => {
    const layer = dispatchLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!dispatch) return;
    for (const l of dispatch.links) {
      const color = l.kind === "assigned" ? "#0284c7" : "#10b981";
      L.polyline(
        [
          [l.from.lat, l.from.lng],
          [l.to.lat, l.to.lng],
        ],
        {
          color,
          weight: 3,
          dashArray: "6 7",
          opacity: 0.9,
          interactive: false,
        },
      ).addTo(layer);
      if (l.label) {
        L.marker([(l.from.lat + l.to.lat) / 2, (l.from.lng + l.to.lng) / 2], {
          icon: linkLabelIcon(l.label, l.kind),
          interactive: false,
          keyboard: false,
        }).addTo(layer);
      }
    }
    for (const o of dispatch.targets) {
      const selected = o.id === dispatch.selectedTargetId;
      L.marker([o.lat, o.lng], {
        icon: orderPinIcon(o.label, o.kind, o.urgent, selected),
        keyboard: false,
        zIndexOffset: selected ? 1800 : o.urgent ? 700 : 600,
      })
        .bindTooltip(o.tip, { ...MAP_TIP, offset: [0, -30] })
        .on("click", () => dispatch.onSelectTarget(o.id))
        .addTo(layer);
    }
  }, [dispatch, container]);

  // Birinchi ma'lumotda hammasini sig'diramiz (mashina yoki haydovchi/buyurtma
  // kelganda); keyingi yangilanishlar xaritani SILJITMAYDI.
  useEffect(() => {
    if (fittedAll.current || !mapRef.current || selectedId) return;
    const any =
      vehicles.some((v) => vehiclePosition(v)) ||
      (dispatch?.people.length ?? 0) > 0 ||
      (dispatch?.targets.length ?? 0) > 0;
    if (!any) return;
    fittedAll.current = true;
    fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles, dispatch, container, selectedId]);

  // Logistika tanlovi: haydovchi/buyurtma va unga bog'liq nuqtalar BIRGA ko'rinsin.
  const focusKey = dispatch?.focus?.key ?? null;
  useEffect(() => {
    const map = mapRef.current;
    const pts = dispatch?.focus?.points ?? [];
    if (!map || !focusKey || pts.length === 0) return;
    if (pts.length === 1)
      map.setView([pts[0].lat, pts[0].lng], Math.max(map.getZoom(), 15));
    else
      map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng] as LatLng)), {
        ...fitPadding(),
        maxZoom: 16,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, container]);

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
      // Strelkalar oralig'i masshtabga qarab: uzoqda zich bo'lib, yo'lni
      // «tikanli sim»ga aylantirardi.
      const arrowEveryM =
        zoom >= 15
          ? 400
          : zoom >= 14
            ? 800
            : zoom >= 13
              ? 1500
              : zoom >= 12
                ? 3000
                : 6000;
      for (const a of routeArrows(live, arrowEveryM)) {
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
        hover.bindTooltip("", { ...MAP_TIP, sticky: true, offset: [0, -8] });
        hover.on("mousemove", (e: L.LeafletMouseEvent) => {
          const p = nearestRoutePoint(timed, e.latlng);
          if (!p?.recordedAt) return;
          const kmh = Math.round((p.speed ?? 0) * 3.6);
          const color = ROUTE_BAND_COLOR[speedBand(kmh, speedLimitKmh)];
          hover.setTooltipContent(
            mapTipHtml({
              glyph: CLOCK_GLYPH,
              color,
              title: hm(p.recordedAt),
              badge: {
                text: t("vehicles.playback.kmh", { speed: kmh }),
                color,
              },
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
      const live =
        vehicles.some((x) => x.id === selectedId) ||
        dispatch?.selectedPersonId === selectedId;
      const end = (kind: "start" | "end", p: (typeof route)[number]) =>
        L.marker([p.lat, p.lng], {
          icon: routeEndIcon(kind),
          keyboard: false,
          zIndexOffset: 500,
        })
          .bindTooltip(
            mapTipHtml({
              glyph: kind === "start" ? "A" : "B",
              color: kind === "start" ? "#10b981" : "#1e293b",
              title: t(`vehicles.mapLegend.${kind}`),
              lines: [p.recordedAt ? hm(p.recordedAt) : null],
            }),
            { ...MAP_TIP, offset: [0, -11] },
          )
          .addTo(layer);
      end("start", first);
      if (!live) end("end", last);
    }
    if (selectedId) {
      for (const st of stops) {
        // Belgi o'zi nima ekanini aytsin: davomiylik, vaqt, joy, dvigatel.
        const tip = mapTipHtml({
          glyph: "P",
          color: st.engineOn ? "#f59e0b" : "#64748b",
          outline: true,
          title: `${t("vehicles.tl.stop")} · ${vehicleDurationText(t, st.minutes)}`,
          lines: [`${hm(st.from)}–${hm(st.to)}`, placeOf(st)],
          badge: st.engineOn
            ? { text: t("vehicles.tl.engineOn"), color: "#d97706" }
            : null,
        });
        L.marker([st.lat, st.lng], {
          icon: stopIcon(st.engineOn),
          keyboard: false,
        })
          .bindTooltip(tip, { ...MAP_TIP, offset: [0, -10] })
          .addTo(layer);
      }
      for (const ev of events) {
        if (ev.lat == null || ev.lng == null || !ALERT_EVENTS.has(ev.kind))
          continue;
        L.marker([ev.lat, ev.lng], { icon: eventIcon(), keyboard: false })
          .bindTooltip(
            mapTipHtml({
              glyph: "!",
              color: "#f59e0b",
              title: t(`vehicles.event.${ev.kind}`),
              lines: [hm(ev.at), placeOf({ lat: ev.lat, lng: ev.lng })],
              badge: (() => {
                const sp = overspeedText(t, {
                  event: ev.kind,
                  speed: ev.speed,
                  detail: ev.detail,
                });
                return sp ? { text: sp, color: "#dc2626" } : null;
              })(),
            }),
            { ...MAP_TIP, offset: [0, -10] },
          )
          .addTo(layer);
      }
    }
    if (!selectedId) {
      fittedFor.current = null;
      return;
    }
    // Logistikada tanlov o'zi sig'diradi (`dispatch.focus`: haydovchi + mijozlar).
    if (dispatch) return;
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
    placeOf,
    zoom,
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
      {liveUpdatedAt && !(selection && onStartPlayback) ? (
        <LiveBadge updatedAt={liveUpdatedAt} />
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
        kind={legendKind}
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

/**
 * «● Jonli · 4 soniya oldin» — xarita o'zi yangilanib turganini ko'rsatadi.
 * Belgisiz odam xaritani «qotib qolgan» deb o'ylardi (foydalanuvchi
 * ko'rsatgan). Ma'lumot 1 daqiqadan eski bo'lsa (internet uzilgan) sariq.
 */
function LiveBadge({ updatedAt }: { updatedAt: number }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(updatedAt);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const sec = Math.max(
    0,
    Math.round((Math.max(now, updatedAt) - updatedAt) / 1000),
  );
  const stale = sec >= 60;
  return (
    <span
      className={cn(
        "pointer-events-none absolute left-3 top-3 z-[500] inline-flex h-9 items-center gap-2 rounded-full border border-border/60 bg-card px-3.5 text-sm font-medium shadow-md",
        stale && "text-amber-700 dark:text-amber-500",
      )}
    >
      <span className="relative flex size-2">
        {!stale ? (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:animate-none" />
        ) : null}
        <span
          className={cn(
            "relative inline-flex size-2 rounded-full",
            stale ? "bg-amber-500" : "bg-emerald-500",
          )}
        />
      </span>
      {/* Eni QOTIRILGAN: ko'rinmas «eng uzun» matnlar bir katakda turadi,
          haqiqiy matn ularning ustida — raqam yoki matn o'zgarganda belgi
          qimirlamaydi (foydalanuvchi ko'rsatgan). Har tilda o'zi ishlaydi. */}
      <span className="grid tabular-nums">
        {[
          t("vehicles.mapLegend.liveNow"),
          t("vehicles.mapLegend.liveSeconds", { count: 59 }),
        ].map((ghost) => (
          <span
            key={ghost}
            aria-hidden
            className="invisible col-start-1 row-start-1"
          >
            {ghost}
          </span>
        ))}
        <span className="col-start-1 row-start-1">
          {stale
            ? t("vehicles.mapLegend.liveStale")
            : sec < 5
              ? t("vehicles.mapLegend.liveNow")
              : t("vehicles.mapLegend.liveSeconds", { count: sec })}
        </span>
      </span>
    </span>
  );
}
