import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Platform, View } from 'react-native';
import type WebViewType from 'react-native-webview';
import { Text } from '~/components/ui';

/*
 * `react-native-webview` ning web implementatsiyasi yo'q, native moduli esa
 * eski dev-build'da bo'lmasligi mumkin. Ikkala holatda ham ilova yiqilmasin —
 * xarita o'rniga izoh chiqadi, manzil qidiruvi baribir ishlaydi.
 */
function loadWebView(): typeof WebViewType | null {
  if (Platform.OS === 'web') return null;
  try {
    return (require('react-native-webview') as { WebView: typeof WebViewType })
      .WebView;
  } catch {
    return null;
  }
}

const WebView = loadWebView();

export interface LeafletMapHandle {
  /** Markerni ko'chirish va o'sha yerga markazlash (qidiruv/GPS natijasi). */
  setPoint: (lat: number, lng: number) => void;
  /** Faqat markazlash — marker joyida qoladi. */
  centerOnPoint: (lat: number, lng: number) => void;
  /** Markerni olib tashlash. */
  clearPoint: () => void;
}

/**
 * OpenStreetMap xaritasi — WebView ichidagi Leaflet.
 *
 * Web ilova ham aynan shu kutubxona va plitkalardan foydalanadi, ya'ni bir
 * manzil ikkala platformada bir nuqtaga tushadi. `react-native-maps` bo'lganda
 * Android'da Google Maps kaliti kerak bo'lardi.
 */
export const LeafletMapView = forwardRef<
  LeafletMapHandle,
  {
    center: [number, number];
    picked: { lat: number; lng: number } | null;
    onPick: (coords: { lat: number; lng: number }) => void;
    unavailableLabel: string;
  }
>(function LeafletMapView({ center, picked, onPick, unavailableLabel }, ref) {
  const webRef = useRef<WebViewType>(null);
  // Boshlang'ich HTML bir marta yasaladi: har render'da yangilansa xarita
  // qayta yuklanib, foydalanuvchi zumi yo'qolardi.
  const htmlRef = useRef(mapHtml(center, picked));

  useImperativeHandle(ref, () => ({
    setPoint: (lat, lng) => {
      webRef.current?.injectJavaScript(`window.setPoint(${lat}, ${lng}); true;`);
    },
    centerOnPoint: (lat, lng) => {
      webRef.current?.injectJavaScript(`window.centerOn(${lat}, ${lng}); true;`);
    },
    clearPoint: () => {
      webRef.current?.injectJavaScript('window.clearPoint(); true;');
    },
  }));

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
      source={{ html: htmlRef.current }}
      // Xarita jestlari WebView ichida qolsin.
      scrollEnabled={false}
      onMessage={(event) => {
        try {
          const next = JSON.parse(event.nativeEvent.data) as {
            lat: number;
            lng: number;
          };
          onPick(next);
        } catch {
          /* buzuq xabar — e'tiborsiz */
        }
      }}
    />
  );
});

/** Leaflet sahifasi: bosilgan yoki sudralgan nuqta RN tomonga yuboriladi. */
function mapHtml(
  center: [number, number],
  picked: { lat: number; lng: number } | null,
): string {
  const lat = picked ? picked.lat : center[0];
  const lng = picked ? picked.lng : center[1];
  const zoom = picked ? 16 : 12;
  const initialMarker = picked
    ? `L.marker([${lat}, ${lng}], { draggable: true }).addTo(map)`
    : 'null';

  return `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <style>html, body, #map { height: 100%; margin: 0; }</style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      var map = L.map('map').setView([${lat}, ${lng}], ${zoom});
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
      }).addTo(map);

      var marker = ${initialMarker};

      function send(latlng) {
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ lat: latlng.lat, lng: latlng.lng })
        );
      }

      function bindDrag() {
        marker.on('dragend', function () { send(marker.getLatLng()); });
      }

      function place(latlng) {
        if (marker) {
          marker.setLatLng(latlng);
        } else {
          marker = L.marker(latlng, { draggable: true }).addTo(map);
          bindDrag();
        }
        send(latlng);
      }

      if (marker) bindDrag();
      map.on('click', function (e) { place(e.latlng); });

      window.setPoint = function (nextLat, nextLng) {
        var latlng = L.latLng(nextLat, nextLng);
        place(latlng);
        map.setView(latlng, 16);
      };

      window.centerOn = function (nextLat, nextLng) {
        map.setView(L.latLng(nextLat, nextLng), Math.max(map.getZoom(), 16));
      };

      window.clearPoint = function () {
        if (marker) {
          map.removeLayer(marker);
          marker = null;
        }
      };
    </script>
  </body>
</html>`;
}
