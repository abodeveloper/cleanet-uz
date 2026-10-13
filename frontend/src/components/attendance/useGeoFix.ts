import { useEffect, useRef, useState } from 'react';

export interface GeoFix {
  lat: number;
  lng: number;
  accuracy: number;
}

export type GeoStatus = 'pending' | 'ok' | 'denied' | 'unavailable';

/** Server chegarasi bilan bir xil (`ATTENDANCE_MAX_ACCURACY_M`). */
export const GEO_MAX_ACCURACY_M = 200;
/** Shundan eski nuqta «eng aniq» bo'lsa ham almashtiriladi — odam yurgan. */
const FIX_MAX_AGE_MS = 20_000;

/**
 * Qurilma joyi. Kuzatib boriladi va ENG ANIQ natija saqlanadi: brauzer
 * avval taxminiy nuqtani (Wi-Fi/antenna bo'yicha, yuzlab metr xato) beradi,
 * GPS bir necha soniyadan keyin aniqlashadi.
 *
 * `coarse` — nuqta bor, lekin u ishonchsiz. Ilgari bunday nuqta ham
 * «Joy aniqlandi» deb ko'rsatilar va serverga ketardi (foydalanuvchi
 * sinovda «joyni noto'g'ri olyapti» deb topgan).
 *
 * Joy mos kelmasa nima bo'lishini SERVER hal qiladi (rad etish yoki rahbar
 * ko'rib chiqishi — korxona sozlamasi).
 */
export function useGeoFix(enabled: boolean) {
  const [status, setStatus] = useState<GeoStatus>('pending');
  const best = useRef<(GeoFix & { at: number }) | null>(null);
  const [fix, setFix] = useState<GeoFix | null>(null);

  const supported = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);

  useEffect(() => {
    if (!enabled || !supported) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          at: now,
        };
        const prev = best.current;
        if (!prev || next.accuracy <= prev.accuracy || now - prev.at > FIX_MAX_AGE_MS) {
          best.current = next;
          setFix({ lat: next.lat, lng: next.lng, accuracy: next.accuracy });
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
    /** Nuqta bor, lekin aniqligi yetarli emas. */
    coarse: fix !== null && fix.accuracy > GEO_MAX_ACCURACY_M,
    current: (): GeoFix | null => {
      const b = best.current;
      return b ? { lat: b.lat, lng: b.lng, accuracy: b.accuracy } : null;
    },
  };
}
