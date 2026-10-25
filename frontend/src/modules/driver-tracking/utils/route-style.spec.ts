import { describe, expect, it } from 'vitest';
import { nearestRoutePoint, routeArrows, routeSegments, speedBand } from './route-style';

/** Shimolga `m` metr. */
const pt = (m: number, kmh: number | null) => ({ lat: 41.3 + m / 111_000, lng: 69.25, speed: kmh == null ? null : kmh / 3.6 });

describe('route-style', () => {
  it('tezlik bandi — sekin / oddiy / chegaradan tez', () => {
    expect(speedBand(5, null)).toBe('slow');
    expect(speedBand(50, null)).toBe('normal');
    expect(speedBand(95, null)).toBe('fast');
    expect(speedBand(70, 60)).toBe('fast');
    expect(speedBand(null, 60)).toBe('normal');
  });

  it('bir xil rangli bo‘laklar uzilishsiz ulanadi', () => {
    const segs = routeSegments([pt(0, 40), pt(100, 40), pt(200, 5), pt(300, 5), pt(400, 40)], null);
    expect(segs.map((s) => s.band)).toEqual(['normal', 'slow', 'normal']);
    // Har bo'lak oldingisining oxiridan boshlanadi.
    expect(segs[1].path[0]).toEqual(segs[0].path[segs[0].path.length - 1]);
  });

  it('strelka har ~1 km da, shimolga qaragan', () => {
    const pts = Array.from({ length: 30 }, (_, i) => pt(i * 100, 40));
    const arrows = routeArrows(pts);
    expect(arrows.length).toBe(2);
    expect(Math.round(arrows[0].bearing) % 360).toBe(0);
  });

  it('eng yaqin nuqta', () => {
    const pts = [pt(0, 10), pt(500, 20), pt(1000, 30)];
    expect(nearestRoutePoint(pts, pt(480, null))).toBe(pts[1]);
  });
});
