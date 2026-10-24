import * as Location from 'expo-location';
import type { DriverLocation } from '@/modules/driver-tracking';

/**
 * Haydovchi telefoni joyi — mashina yonida ekanini tekshirish uchun (web
 * `driver-location.ts` bilan bir xil vazifa). Ruxsat berilmasa yoki GPS
 * javob bermasa `null` — xato emas: server «joyingiz aniqlanmadi» deydi va
 * varaq so'rov yuborishni taklif qiladi.
 */
export async function getDriverLocation(timeoutMs = 12_000): Promise<DriverLocation | null> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return null;
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (!position) return null;
    const { latitude, longitude, accuracy } = position.coords;
    return {
      lat: latitude,
      lng: longitude,
      accuracy: accuracy != null && Number.isFinite(accuracy) ? Math.round(accuracy) : null,
    };
  } catch {
    return null;
  }
}
