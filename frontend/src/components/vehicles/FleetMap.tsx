import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ScanSearch } from "lucide-react";
import {
  ALERT_EVENTS,
  vehicleMapState,
  vehiclePosition,
  type Vehicle,
  type VehicleDayHistory,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { workshopIcon } from "@/components/maps/map-markers";
import { getDefaultMapCenter, safeInvalidateMapSize } from "@/lib/map-utils";
import { useTranslation } from "@/i18n";
import { eventIcon, stopIcon, vehicleIcon } from "./vehicle-marker";

const MAX_ZOOM = 19;
/** Yo'l chizig'i — brend yashili (Leaflet CSS o'zgaruvchisini o'qimaydi). */
const ROUTE_COLOR = "#10b981";
type LatLng = [number, number];

/**
 * Mashinalar xaritasi — hamma mashina, tanlanganining bugungi yo'li.
 * Xarita faqat BIRINCHI yuklashda va TANLOV o'zgarganda siljiydi: 10
 * soniyalik yangilanish odam qarab turgan joyni tortib ketmasin.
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
}: {
  vehicles: Vehicle[];
  selectedId: string | null;
  route: { lat: number; lng: number }[];
  /** Yo'l qaysi mashina va kunniki — o'zgarsa xarita yangi yo'lga sig'adi. */
  routeKey: string | null;
  /** Tanlangan kunning to'xtashlari va joyi bor hodisalari. */
  stops?: VehicleDayHistory["stops"];
  events?: VehicleDayHistory["events"];
  workshop: { lat: number; lng: number } | null;
  now: number;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  const markerLayer = useRef<L.LayerGroup | null>(null);
  const fittedAll = useRef(false);
  /** Qaysi tanlov uchun xarita allaqachon sig'dirilgan (yo'l kelgach bir marta). */
  const fittedFor = useRef<string | null>(null);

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

  // Belgilar.
  useEffect(() => {
    const layer = markerLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (workshop) {
      L.marker([workshop.lat, workshop.lng], {
        icon: workshopIcon(),
        keyboard: false,
      }).addTo(layer);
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
    if (selectedId) {
      for (const st of stops) {
        L.marker([st.lat, st.lng], {
          icon: stopIcon(st.engineOn),
          keyboard: false,
        }).addTo(layer);
      }
      for (const ev of events) {
        if (ev.lat == null || ev.lng == null || !ALERT_EVENTS.has(ev.kind))
          continue;
        const label = document.createElement("span");
        label.textContent = t(`vehicles.event.${ev.kind}`);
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
    const v = vehicles.find((x) => x.id === selectedId);
    const pts: LatLng[] = [...path];
    const pos = v ? vehiclePosition(v) : null;
    // O'tgan kunda — faqat o'sha kunning yo'li (hozirgi joy boshqa joyda bo'lishi mumkin).
    if (pos && path.length < 2) pts.push([pos.lat, pos.lng]);
    if (pts.length === 0) return;
    fittedFor.current = key;
    // Panel almashganda konteyner o'lchami o'zgargan bo'lishi mumkin.
    map.invalidateSize();
    // Animatsiyasiz: nuqtaga yaqinlashish animatsiyasi tugamay yo'l kelsa,
    // u yo'lni sig'dirishni bosib ketardi.
    if (pts.length === 1)
      map.setView(pts[0], Math.max(map.getZoom(), 15), { animate: false });
    else
      map.fitBounds(L.latLngBounds(pts), {
        padding: [60, 60],
        maxZoom: 16,
        animate: false,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, route, routeKey, stops, events, vehicles, container]);

  return (
    <div className="relative isolate h-full min-h-[320px]">
      {/* Sinf O'ZGARMAS — Leaflet o'z sinflarini qo'shadi. */}
      <div ref={setContainer} className="absolute inset-0 z-0" />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="absolute left-3 top-3 z-[500] border border-border/60 bg-card text-foreground shadow-md hover:bg-muted"
        onClick={fitAll}
      >
        <ScanSearch className="size-4" />
        {t("customers.map.fitAll")}
      </Button>
    </div>
  );
}
