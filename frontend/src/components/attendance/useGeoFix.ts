import { useEffect, useRef, useState } from 'react';

export interface GeoFix {
  lat: number;
  lng: number;
  accuracy: number;
}

export type GeoStatus = 'pending' | 'ok' | 'denied' | 'unavailable';

/**
 * Qurilma joyi. Kuzatib boriladi va ENG ANIQ natija saqlanadi: brauzer
 * avval taxminiy nuqtani (yuzlab metr) beradi, GPS bir necha soniyadan
 * keyin aniqlashadi — kamera sanog'i tugaguncha odatda yetib oladi.
 *
 * Joy bo'lmasa belgilash TO'SILMAYDI: server yozuvni «rahbar ko'rib
 * chiqadi» ga tushiradi (qaror serverda).
 */
export function useGeoFix(enabled: boolean) {
  const [status, setStatus] = useState<GeoStatus>('pending');
  const best = useRef<GeoFix | null>(null);
  const [fix, setFix] = useState<GeoFix | null>(null);

  const supported = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);

  useEffect(() => {
    if (!enabled || !supported) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        if (!best.current || next.accuracy <= best.current.accuracy) {
          best.current = next;
          setFix(next);
        }
        setStatus('ok');
      },
      (err) => {
        if (best.current) return;
        setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, supported]);

  return {
    status: supported ? status : ('unavailable' as const),
    fix,
    current: () => best.current,
  };
}
