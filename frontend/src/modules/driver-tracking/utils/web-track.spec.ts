import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { capQueue, shouldKeepPoint, WEB_TRACK_MAX_QUEUE } from './web-track';

const RULE = { intervalSec: 30, distanceM: 50 };
const p = (sec: number, lat = 41.3, extra = {}) => ({
  lat,
  lng: 69.2,
  recordedAt: new Date(Date.UTC(2026, 10, 12, 8, 0, sec)).toISOString(),
  ...extra,
});

describe('brauzerdan joy yuborish', () => {
  it('birinchi nuqta olinadi, keyin vaqt YOKI masofa bo‘yicha', () => {
    expect(shouldKeepPoint(null, p(0), RULE)).toBe(true);
    expect(shouldKeepPoint(p(0), p(10), RULE)).toBe(false);
    expect(shouldKeepPoint(p(0), p(30), RULE)).toBe(true);
    expect(shouldKeepPoint(p(0), p(10, 41.301), RULE)).toBe(true); // ~111 m
  });

  it('noaniq va orqaga ketgan nuqta olinmaydi', () => {
    expect(shouldKeepPoint(null, p(0, 41.3, { accuracy: 1500 }), RULE)).toBe(false);
    expect(shouldKeepPoint(p(30), p(0), RULE)).toBe(false);
  });

  it('navbat chegarasida eng eskilari tushadi', () => {
    const q = Array.from({ length: WEB_TRACK_MAX_QUEUE + 5 }, (_, i) => p(i));
    const capped = capQueue(q);
    expect(capped).toHaveLength(WEB_TRACK_MAX_QUEUE);
    expect(capped[0]).toBe(q[5]);
  });

  it('qobiqqa ulangan va qaror serverdan (`status().track`)', () => {
    const layout = readFileSync('src/components/layout/DashboardLayout.tsx', 'utf8');
    expect(layout).toContain('useWebDriverTracking()');
    const hook = readFileSync('src/modules/driver-tracking/hooks/useWebDriverTracking.ts', 'utf8');
    expect(hook).toContain('driverTrackingApi.status()');
    expect(hook).toContain('status.track');
    // Brauzer manbasi belgilanadi — uning jimligi «signal yo'q» emas.
    expect(hook).toContain("sendPoints(batch, 'web')");
  });
});
