import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { driverTrackingApi } from '../api/driver-tracking.api';
import type { TrackPointInput } from '../types';
import { capQueue, shouldKeepPoint } from '../utils/web-track';

/** Holat shu oraliqda so'raladi (mobil ilova bilan bir xil). */
const STATUS_POLL_MS = 45_000;
/** Yig'ilgan nuqtalar shu oraliqda yuboriladi. */
const FLUSH_MS = 30_000;

/**
 * Haydovchi sahifasi OCHIQ turganda joyni brauzerdan yuborish. Tracker yo'q
 * va mobil ilova o'rnatilmagan korxonada dispetcher haydovchini xaritada
 * shu bilan ko'radi. Qaror serverda: faqat YO'LDA va trackerli mashinada
 * bo'lmasa (`track`); aks holda kuzatuv to'xtaydi. Brauzer yopilsa yoki
 * ekran o'chsa yuborish to'xtaydi — bu fon kuzatuvi EMAS.
 */
export function useWebDriverTracking() {
  const enabled = useAuthStore((s) => Boolean(s.token) && s.user?.role === 'driver');
  const queue = useRef<TrackPointInput[]>([]);
  const last = useRef<TrackPointInput | null>(null);

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.geolocation) return;
    let watchId: number | null = null;
    let rule = { intervalSec: 30, distanceM: 50 };
    let cancelled = false;

    const stopWatch = () => {
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
    };
    const startWatch = () => {
      if (watchId != null) return;
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const point: TrackPointInput = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? undefined,
            speed: pos.coords.speed ?? undefined,
            recordedAt: new Date(pos.timestamp).toISOString(),
          };
          if (!shouldKeepPoint(last.current, point, rule)) return;
          last.current = point;
          queue.current = capQueue([...queue.current, point]);
        },
        // Ruxsat berilmagan / joy o'chiq — jim: ish to'xtamaydi.
        (err) => {
          if (err.code === err.PERMISSION_DENIED) stopWatch();
        },
        { enableHighAccuracy: true, maximumAge: 10_000 },
      );
    };

    const flush = async () => {
      if (queue.current.length === 0) return;
      const batch = queue.current;
      queue.current = [];
      try {
        const res = await driverTrackingApi.sendPoints(batch, 'web');
        if (!res.track) stopWatch();
      } catch {
        // Internet yo'q — keyingi safar qayta yuboriladi.
        queue.current = capQueue([...batch, ...queue.current]);
      }
    };

    const check = async () => {
      try {
        const status = await driverTrackingApi.status();
        if (cancelled) return;
        rule = { intervalSec: status.intervalSec, distanceM: status.distanceM };
        if (status.track) startWatch();
        else {
          await flush();
          stopWatch();
        }
      } catch {
        /* keyingi tekshiruvda */
      }
    };

    void check();
    const poll = window.setInterval(check, STATUS_POLL_MS);
    const send = window.setInterval(flush, FLUSH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
      else void flush();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.clearInterval(send);
      document.removeEventListener('visibilitychange', onVisible);
      stopWatch();
      void flush();
    };
  }, [enabled]);
}
