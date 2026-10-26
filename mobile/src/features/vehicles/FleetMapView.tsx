import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import type WebViewType from 'react-native-webview';
import { Text } from '~/components/ui';

/*
 * `react-native-webview` web'da yo'q va eski dev-build'da bo'lmasligi
 * mumkin — ilova yiqilmasin, xarita o'rnida izoh (`LeafletMapView` bilan
 * bir xil yo'l).
 */
function loadWebView(): typeof WebViewType | null {
  if (Platform.OS === 'web') return null;
  try {
    return (require('react-native-webview') as { WebView: typeof WebViewType }).WebView;
  } catch {
    return null;
  }
}

const WebView = loadWebView();

export interface FleetMapMarker {
  id: string;
  lat: number;
  lng: number;
  /** Holat rangi (hex). */
  color: string;
  label: string;
  /** Yurayotganda yo'nalish (gradus) — belgi ichida navigatsiya o'qi. */
  course?: number | null;
  /**
   * `stop` — buyurtma nuqtasi (raqam doirada); default `vehicle` —
   * mashina (mashina/strelka ikonkasi).
   */
  kind?: 'vehicle' | 'stop';
}

export interface FleetMapData {
  markers: FleetMapMarker[];
  /** Tanlangan kunning yo'li. */
  route?: [number, number][];
  /** Yo'l TEZLIK bo'yicha rangli bo'laklari (`routeSegments`, web bilan bir xil). */
  segments?: { color: string; path: [number, number][] }[];
  /** Yo'nalish strelkalari (`routeArrows`). */
  arrows?: { lat: number; lng: number; bearing: number }[];
  /** To'xtashlar; `warn` — dvigatel yoniq turgan (salt); `tip` — bosilganda chiqadigan izoh. */
  stops?: { lat: number; lng: number; warn: boolean; tip?: string }[];
  workshop?: { lat: number; lng: number } | null;
  /** Sex belgisi bosilganda chiqadigan nom. */
  workshopLabel?: string;
  /** Yo'l boshi (A) va oxiri (B, faqat o'tgan kunda) — bosilganda vaqti. */
  start?: { lat: number; lng: number; tip: string } | null;
  end?: { lat: number; lng: number; tip: string } | null;
  /** Yo'lni qayta o'ynatish: joriy nuqta va bosib o'tilgan nuqtalar soni (to'q chiziq). */
  playhead?: { lat: number; lng: number } | null;
  playedCount?: number;
  /** Hodisalar (tezlik oshdi, quvvat uzildi …) — «!» belgisi, bosilganda nomi va vaqti. */
  events?: { lat: number; lng: number; tip: string }[];
  /** Hududlar (geozona) — punktir doira, bosilganda nomi (web `FleetMap` bilan bir xil rang). */
  zones?: { lat: number; lng: number; radiusM: number; tip: string }[];
  selectedId?: string | null;
}

/**
 * Mashinalar xaritasi — WebView ichidagi Leaflet (OpenStreetMap), web
 * `FleetMap` bilan bir xil plitkalar. Ma'lumot har o'zgarganda
 * `window.render` bilan yuboriladi (sahifa qayta yuklanmaydi — zum
 * saqlanadi); xarita faqat `fitKey` o'zgarganda qayta sig'diriladi
 * (birinchi yuklash, boshqa kun yoki mashina).
 */
export function FleetMapView({
  data,
  fitKey,
  onSelect,
  unavailableLabel,
}: {
  data: FleetMapData;
  fitKey: string;
  onSelect?: (id: string) => void;
  unavailableLabel: string;
}) {
  const webRef = useRef<WebViewType>(null);
  const ready = useRef(false);
  const lastFit = useRef<string | null>(null);
  const html = useRef(MAP_HTML);

  const push = () => {
    if (!ready.current) return;
    const fit = lastFit.current !== fitKey;
    lastFit.current = fitKey;
    webRef.current?.injectJavaScript(`window.render(${JSON.stringify(data)}, ${fit}); true;`);
  };

  // Ma'lumot yoki kun almashganda xaritaga yuboriladi.
  useEffect(push);

  if (!WebView) {
    return (
      <View className="flex-1 items-center justify-center p-6">
        <Text tone="muted" className="text-center">
          {unavailableLabel}
        </Text>
      </View>
    );
  }

  return (
    <WebView
      ref={webRef}
      originWhitelist={['*']}
      source={{ html: html.current }}
      scrollEnabled={false}
      onLoadEnd={() => {
        ready.current = true;
        lastFit.current = null;
        push();
      }}
      onMessage={(event) => {
        const id = event.nativeEvent.data;
        if (id) onSelect?.(id);
      }}
    />
  );
}

const MAP_HTML = `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <style>
      html, body, #map { height: 100%; margin: 0; }
      .veh { width: 100%; display: flex; flex-direction: column; align-items: center; white-space: nowrap; }
      .veh i { box-sizing: border-box; width: 28px; height: 28px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.35); color: #fff; display: flex; align-items: center; justify-content: center; }
      .veh.sel i { width: 34px; height: 34px; }
      .lowzoom .veh:not(.sel) span { display: none; }
      .veh span { margin-top: 3px; font: 700 10px ui-monospace, Menlo, monospace; letter-spacing: .3px; background: #fff; padding: 1px 4px; border: 1px solid #262626; border-radius: 4px; box-shadow: 0 1px 2px rgba(0,0,0,.25); color: #171717; }
      .arr { width: 14px; height: 14px; display: flex; align-items: center; justify-content: center; }
      .stop { box-sizing: border-box; width: 18px; height: 18px; border-radius: 50%; background: #fff; border: 2px solid #64748b; color: #475569; font: 700 9px sans-serif; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(0,0,0,.25); }
      .stop.warn { border-color: #f59e0b; color: #d97706; }
      .ab { box-sizing: border-box; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; color: #fff; font: 700 11px sans-serif; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
      .ab.a { background: #10b981; } .ab.b { background: #1e293b; }
      .ph { box-sizing: border-box; width: 20px; height: 20px; border-radius: 50%; background: #047857; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.45); }
      .ev { box-sizing: border-box; width: 20px; height: 20px; border-radius: 50%; background: #f59e0b; border: 2px solid #fff; color: #fff; font: 700 11px sans-serif; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
      .ws { width: 16px; height: 16px; border-radius: 4px; background: #e11d48; border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      var map = L.map('map', { zoomControl: false }).setView([41.31, 69.28], 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      var layer = L.layerGroup().addTo(map);
      // Mashina belgilari ALOHIDA va doimiy: har yangilanishda qayta chizilmaydi,
      // yangi joyga silliq siljiydi (web FleetMap bilan bir xil). Ilgari hammasi
      // o'chirib chizilar va belgi sakrar edi — xarita «qotib turibdi» bo'lib ko'rinardi.
      var vehLayer = L.layerGroup().addTo(map);
      var markers = {};
      var GLIDE_MS = 1200, GLIDE_MAX_M = 3000, LABEL_MIN_ZOOM = 11;
      function glide(e, to) {
        var from = e.mk.getLatLng();
        if (from.equals(to)) return;
        if (e.frame) cancelAnimationFrame(e.frame);
        if (from.distanceTo(to) > GLIDE_MAX_M) { e.mk.setLatLng(to); return; }
        var start = performance.now();
        function step(t) {
          var k = Math.min(1, (t - start) / GLIDE_MS), q = 1 - Math.pow(1 - k, 3);
          e.mk.setLatLng([from.lat + (to.lat - from.lat) * q, from.lng + (to.lng - from.lng) * q]);
          e.frame = k < 1 ? requestAnimationFrame(step) : 0;
        }
        e.frame = requestAnimationFrame(step);
      }
      // Kichik masshtabda raqam yozilmaydi — yonma-yon mashinalar ustma-ust tushardi.
      function syncLabels() { document.body.classList.toggle('lowzoom', map.getZoom() < LABEL_MIN_ZOOM); }
      map.on('zoomend', syncLabels);
      syncLabels();
      var NAV = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 2.5 19.5 20.5 12 16.5 4.5 20.5Z"/></svg>';
      var CAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>';
      var ARROW = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1.5 10.5 10 6 7.6 1.5 10Z" fill="#fff" stroke="rgba(15,23,42,.55)" stroke-width="1" stroke-linejoin="round"/></svg>';
      function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
      window.render = function (d, fit) {
        layer.clearLayers();
        var bounds = [];
        (d.zones || []).forEach(function (z) {
          L.circle([z.lat, z.lng], { radius: z.radiusM, color: '#6366f1', weight: 1.5, dashArray: '6 6', fillColor: '#6366f1', fillOpacity: 0.06 })
            .bindPopup(esc(z.tip), { closeButton: false })
            .addTo(layer);
        });
        if (d.route && d.route.length > 1) {
          var line = { lineCap: 'round', lineJoin: 'round', interactive: false };
          if (d.segments && d.segments.length) {
            // Oq ramka + tezlik rangidagi bo'laklar (web FleetMap bilan bir xil).
            L.polyline(d.route, Object.assign({ color: '#fff', weight: 9, opacity: 0.95 }, line)).addTo(layer);
            d.segments.forEach(function (s) {
              L.polyline(s.path, Object.assign({ color: s.color, weight: 5, opacity: 1 }, line)).addTo(layer);
            });
          } else {
            L.polyline(d.route, Object.assign({ color: '#10b981', weight: 4, opacity: 0.85 }, line)).addTo(layer);
          }
          if (d.playhead && d.playedCount > 1) {
            L.polyline(d.route.slice(0, d.playedCount), Object.assign({ color: '#047857', weight: 6, opacity: 0.95 }, line)).addTo(layer);
          }
          (d.arrows || []).forEach(function (a) {
            L.marker([a.lat, a.lng], { interactive: false, icon: L.divIcon({ className: '', html: '<div class="arr" style="transform:rotate(' + Math.round(a.bearing) + 'deg)">' + ARROW + '</div>', iconSize: [14, 14], iconAnchor: [7, 7] }) }).addTo(layer);
          });
          d.route.forEach(function (p) { bounds.push(p); });
        }
        (d.stops || []).forEach(function (s) {
          var sm = L.marker([s.lat, s.lng], { icon: L.divIcon({ className: '', html: '<div class="stop' + (s.warn ? ' warn' : '') + '">P</div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(layer);
          if (s.tip) sm.bindPopup(esc(s.tip), { closeButton: false });
        });
        [['a', 'A', d.start], ['b', 'B', d.end]].forEach(function (x) {
          if (!x[2]) return;
          L.marker([x[2].lat, x[2].lng], { icon: L.divIcon({ className: '', html: '<div class="ab ' + x[0] + '">' + x[1] + '</div>', iconSize: [22, 22], iconAnchor: [11, 11] }), zIndexOffset: 500 })
            .bindPopup(esc(x[2].tip), { closeButton: false })
            .addTo(layer);
        });
        (d.events || []).forEach(function (e) {
          L.marker([e.lat, e.lng], { icon: L.divIcon({ className: '', html: '<div class="ev">!</div>', iconSize: [20, 20], iconAnchor: [10, 10] }) })
            .bindPopup(esc(e.tip), { closeButton: false })
            .addTo(layer);
        });
        if (d.workshop) {
          var wm = L.marker([d.workshop.lat, d.workshop.lng], { icon: L.divIcon({ className: '', html: '<div class="ws"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(layer);
          if (d.workshopLabel) wm.bindPopup(esc(d.workshopLabel), { closeButton: false });
        }
        var seen = {};
        d.markers.forEach(function (m) {
          seen[m.id] = true;
          var sel = m.id === d.selectedId;
          var isStop = m.kind === 'stop';
          var glyph = isStop
            ? '<b style="font:700 11px ui-sans-serif,system-ui,sans-serif">' + esc(m.label) + '</b>'
            : (m.course != null ? '<b style="display:flex;transform:rotate(' + Math.round(m.course) + 'deg)">' + NAV + '</b>' : CAR);
          // Stop: raqam doirada; mashina: ikonka + pastida lavha.
          var html = isStop
            ? '<div class="veh' + (sel ? ' sel' : '') + '"><i style="background:' + m.color + '">' + glyph + '</i></div>'
            : '<div class="veh' + (sel ? ' sel' : '') + '"><i style="background:' + m.color + '">' + glyph + '</i><span>' + esc(m.label) + '</span></div>';
          // Belgi o'lchami = doira; raqam lavhasi uning ostida markazlangan holda chetga chiqadi.
          var size = sel ? 34 : 28;
          var e = markers[m.id];
          if (!e) {
            e = markers[m.id] = { mk: L.marker([m.lat, m.lng], { keyboard: false }).addTo(vehLayer), html: '' };
            e.mk.on('click', function () { window.ReactNativeWebView.postMessage(m.id); });
          } else {
            glide(e, L.latLng(m.lat, m.lng));
          }
          // Ikonka faqat o'zgarganda almashtiriladi (aks holda DOM har safar qayta quriladi).
          if (e.html !== html) {
            e.mk.setIcon(L.divIcon({ className: '', html: html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }));
            e.html = html;
          }
          e.mk.setZIndexOffset(sel ? 1000 : 0);
          bounds.push([m.lat, m.lng]);
        });
        Object.keys(markers).forEach(function (id) {
          if (seen[id]) return;
          if (markers[id].frame) cancelAnimationFrame(markers[id].frame);
          vehLayer.removeLayer(markers[id].mk);
          delete markers[id];
        });
        if (d.playhead) {
          L.marker([d.playhead.lat, d.playhead.lng], { icon: L.divIcon({ className: '', html: '<div class="ph"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 3000 }).addTo(layer);
          var ll = L.latLng(d.playhead.lat, d.playhead.lng);
          if (!fit && !map.getBounds().pad(-0.15).contains(ll)) map.panTo(ll);
        }
        if (fit && bounds.length) {
          if (bounds.length === 1) map.setView(bounds[0], 15);
          else map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
        }
      };
    </script>
  </body>
</html>`;
