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
}

export interface FleetMapData {
  markers: FleetMapMarker[];
  /** Tanlangan kunning yo'li. */
  route?: [number, number][];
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
      .veh { display: flex; align-items: center; gap: 4px; white-space: nowrap; }
      .veh i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
      .veh span { font: 600 11px -apple-system, Roboto, sans-serif; background: #fff; padding: 1px 5px; border-radius: 6px; box-shadow: 0 1px 2px rgba(0,0,0,.25); color: #111; }
      .veh.sel i { width: 18px; height: 18px; }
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
          L.polyline(d.route, { color: '#10b981', weight: 4, opacity: 0.85 }).addTo(layer);
          if (d.playhead && d.playedCount > 1) {
            L.polyline(d.route.slice(0, d.playedCount), { color: '#047857', weight: 6, opacity: 0.95 }).addTo(layer);
          }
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
        d.markers.forEach(function (m) {
          var sel = m.id === d.selectedId;
          var html = '<div class="veh' + (sel ? ' sel' : '') + '"><i style="background:' + m.color + '"></i><span>' + esc(m.label) + '</span></div>';
          var mk = L.marker([m.lat, m.lng], { icon: L.divIcon({ className: '', html: html, iconSize: null, iconAnchor: [8, 8] }), zIndexOffset: sel ? 1000 : 0 }).addTo(layer);
          mk.on('click', function () { window.ReactNativeWebView.postMessage(m.id); });
          bounds.push([m.lat, m.lng]);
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
