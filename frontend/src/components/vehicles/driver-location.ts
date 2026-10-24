import type { DriverLocation } from "@/modules/driver-tracking";

/**
 * Haydovchi telefoni / kompyuteri joyi — mashina yonida ekanini tekshirish
 * uchun. Ruxsat berilmasa yoki aniqlanmasa `null` (xato emas): server
 * «joyingiz aniqlanmadi» deydi va oyna so'rov yuborishni taklif qiladi.
 */
export function getDriverLocation(
  timeoutMs = 10_000,
): Promise<DriverLocation | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: Number.isFinite(p.coords.accuracy)
            ? Math.round(p.coords.accuracy)
            : null,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}
