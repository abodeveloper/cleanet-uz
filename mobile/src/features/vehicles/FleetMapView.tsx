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
  /** To'xtashlar; `warn` — dvigatel yoniq turgan (salt). */
  stops?: { lat: number; lng: number; warn: boolean }[];
  workshop?: { lat: number; lng: number } | null;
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
      .stop { width: 16px; height: 16px; border-radius: 4px; background: #64748b; color: #fff; font: 700 10px sans-serif; display: flex; align-items: center; justify-content: center; }
      .stop.warn { background: #d97706; }
      .ws { width: 14px; height: 14px; border-radius: 3px; background: #0f766e; border: 2px solid #fff; }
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
        if (d.route && d.route.length > 1) {
          L.polyline(d.route, { color: '#2563eb', weight: 4, opacity: 0.8 }).addTo(layer);
          d.route.forEach(function (p) { bounds.push(p); });
        }
        (d.stops || []).forEach(function (s) {
          L.marker([s.lat, s.lng], { icon: L.divIcon({ className: '', html: '<div class="stop' + (s.warn ? ' warn' : '') + '">P</div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(layer);
        });
        if (d.workshop) {
          L.marker([d.workshop.lat, d.workshop.lng], { icon: L.divIcon({ className: '', html: '<div class="ws"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) }).addTo(layer);
        }
        d.markers.forEach(function (m) {
          var sel = m.id === d.selectedId;
          var html = '<div class="veh' + (sel ? ' sel' : '') + '"><i style="background:' + m.color + '"></i><span>' + esc(m.label) + '</span></div>';
          var mk = L.marker([m.lat, m.lng], { icon: L.divIcon({ className: '', html: html, iconSize: null, iconAnchor: [8, 8] }), zIndexOffset: sel ? 1000 : 0 }).addTo(layer);
          mk.on('click', function () { window.ReactNativeWebView.postMessage(m.id); });
          bounds.push([m.lat, m.lng]);
        });
        if (fit && bounds.length) {
          if (bounds.length === 1) map.setView(bounds[0], 15);
          else map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
        }
      };
    </script>
  </body>
</html>`;
