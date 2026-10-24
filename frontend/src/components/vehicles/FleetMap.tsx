import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Maximize2, Minimize2, ScanSearch } from "lucide-react";
import {
  ALERT_EVENTS,
  vehicleDurationText,
  vehicleMapState,
  vehiclePosition,
  type Vehicle,
  type VehicleDayHistory,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { workshopIcon } from "@/components/maps/map-markers";
import { getDefaultMapCenter, safeInvalidateMapSize } from "@/lib/map-utils";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { VehicleMapLegend } from "./VehicleMapLegend";
import { readLegendOpen } from "./map-legend-store";
import {
  eventIcon,
  routeEndIcon,
  stopIcon,
  vehicleIcon,
} from "./vehicle-marker";

const MAX_ZOOM = 19;
const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));
/** Yo'l chizig'i — brend yashili (Leaflet CSS o'zgaruvchisini o'qimaydi). */
const ROUTE_COLOR = "#10b981";
type LatLng = [number, number];

/**
 * Mashinalar xaritasi — hamma mashina, tanlanganining kun yo'li.
 * Xarita faqat BIRINCHI yuklashda va TANLOV o'zgarganda siljiydi: 10
 * soniyalik yangilanish odam qarab turgan joyni tortib ketmasin.
 *
 * Mashina tanlangan bo'lsa (mashina sahifasi) chap tepadagi tugma «Butun
 * yo'lni ko'rsatish» — kun yo'li (bugun — hozirgi joy bilan). Ilgari u
 * ham butun parkni va sexni sig'dirar edi va bitta mashina sahifasida
 * xarita boshqa joyga sakrardi. To'liq ekran — o'ng tepada (Esc chiqaradi);
 * kun yorlig'i (`caption`) va «Belgilar» u bilan birga o'tadi.
 */
export function FleetMap({
  vehicles,
  selectedId,
  route,
  routeKey,
  stops = [],
  events = [],
  workshop,
  now,
  onSelect,
  caption,
}: {
  vehicles: Vehicle[];
  selectedId: string | null;
  route: { lat: number; lng: number; recordedAt?: string }[];
  /** Yo'l qaysi mashina va kunniki — o'zgarsa xarita yangi yo'lga sig'adi. */
  routeKey: string | null;
  /** Tanlangan kunning to'xtashlari va joyi bor hodisalari. */
  stops?: VehicleDayHistory["stops"];
  events?: VehicleDayHistory["events"];
  workshop: { lat: number; lng: number } | null;
  now: number;
  onSelect: (id: string) => void;
  /** Xarita tepasidagi yorliq (masalan «Kecha · 23,4 km») — to'liq ekranda ham. */
  caption?: string | null;
}) {
  const { t } = useTranslation();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  const markerLayer = useRef<L.LayerGroup | null>(null);
  const fittedAll = useRef(false);
  /** Qaysi tanlov uchun xarita allaqachon sig'dirilgan (yo'l kelgach bir marta). */
  const fittedFor = useRef<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(readLegendOpen);
  const [fullscreen, setFullscreen] = useState(false);
  // Yo'lni sig'dirish effekti panel almashganda qayta ishlamasin — ref orqali o'qiydi.
  const legendOpenRef = useRef(legendOpen);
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
    routeLayer.current = L.layerGroup().addTo(map);
    markerLayer.current = L.layerGroup().addTo(map);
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
        ),
        keyboard: false,
        zIndexOffset: selected ? 2000 : state === "moving" ? 1000 : 0,
      })
        .on("click", () => onSelect(v.id))
        .addTo(layer);
    }
    if (!fittedAll.current && vehicles.length > 0) {
      fittedAll.current = true;
      if (!selectedId) fitAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles, selectedId, workshop, now, container, onSelect, t]);

  // Tanlangan mashinaning yo'li va unga yaqinlashish.
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayer.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const path = route.map((p) => [p.lat, p.lng] as LatLng);
    if (selectedId && path.length > 1) {
      L.polyline(path, { color: ROUTE_COLOR, weight: 4, opacity: 0.85 }).addTo(
        layer,
      );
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
  }, [selectedId, route, routeKey, stops, events, vehicles, container]);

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
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="absolute left-3 top-3 z-[500] border border-border/60 bg-card text-foreground shadow-md hover:bg-muted"
        onClick={() => (selection ? fitSelection(true) : fitAll())}
      >
        <ScanSearch className="size-4" />
        {selection
          ? t("vehicles.mapLegend.fitRoute")
          : t("customers.map.fitAll")}
      </Button>
      {caption ? (
        <span className="pointer-events-none absolute left-1/2 top-3 z-[500] hidden -translate-x-1/2 rounded-full bg-card/95 px-3 py-1.5 text-sm font-medium shadow-md sm:block">
          {caption}
        </span>
      ) : null}
      <Button
        type="button"
        size="icon"
        variant="secondary"
        className="absolute right-3 top-3 z-[500] size-9 border border-border/60 bg-card text-foreground shadow-md hover:bg-muted"
        onClick={() => setFullscreen((v) => !v)}
        aria-label={
          fullscreen
            ? t("vehicles.mapLegend.exitFullscreen")
            : t("vehicles.mapLegend.fullscreen")
        }
        title={
          fullscreen
            ? t("vehicles.mapLegend.exitFullscreen")
            : t("vehicles.mapLegend.fullscreen")
        }
      >
        {fullscreen ? (
          <Minimize2 className="size-4" />
        ) : (
          <Maximize2 className="size-4" />
        )}
      </Button>
      <VehicleMapLegend open={legendOpen} onOpenChange={setLegendOpen} />
    </div>
  );
  // To'liq ekran — `body` ga portal: kartaning `sticky` qatlami ichida qolsa
  // yon menyu ustidan chiqa olmasdi. Konteyner almashadi va xarita qayta
  // quriladi — yo'l yana sig'diriladi.
  return fullscreen ? createPortal(content, document.body) : content;
}
