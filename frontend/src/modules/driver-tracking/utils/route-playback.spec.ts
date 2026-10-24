import { describe, expect, it } from "vitest";
import { liveRoute, nearestPointIndex, playbackFrame } from "./route-playback";

const pts = [0, 30, 60, 90].map((s) => ({
  lat: 41 + s / 1000,
  lng: 69,
  accuracy: null,
  speed: s / 3.6,
  course: 90,
  recordedAt: new Date(Date.UTC(2026, 9, 24, 8, 0, s)).toISOString(),
}));

describe("route playback", () => {
  it("vaqtga eng yaqin nuqta", () => {
    expect(nearestPointIndex(pts, "2026-10-24T08:00:40Z")).toBe(1);
    expect(nearestPointIndex(pts, "2026-10-24T08:00:50Z")).toBe(2);
    expect(nearestPointIndex(pts, "2026-10-24T07:00:00Z")).toBe(0);
    expect(nearestPointIndex(pts, "2026-10-24T09:00:00Z")).toBe(3);
  });

  it("kadr: km/soat va chegaradan tashqari indeks", () => {
    expect(playbackFrame(pts, 2)).toMatchObject({ speedKmh: 60, course: 90 });
    expect(playbackFrame(pts, 99)?.at).toBe(pts[3].recordedAt);
    expect(playbackFrame([], 0)).toBeNull();
  });

  it("jonli yo‘l faqat YANGIROQ joy bilan uzayadi", () => {
    const live = { lat: 1, lng: 2, recordedAt: "2026-10-24T08:02:00Z" };
    expect(liveRoute(pts, live)).toHaveLength(5);
    expect(
      liveRoute(pts, { ...live, recordedAt: "2026-10-24T08:00:10Z" }),
    ).toHaveLength(4);
    expect(liveRoute([], live)).toHaveLength(0);
  });
});
