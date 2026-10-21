import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { driverTrackingApi, type TrackPointInput } from '@/modules/driver-tracking';
import { useAuthStore } from '~/stores/auth-store';

/**
 * Haydovchi joyini FONDA yuborish (ekran o'chiq, navigator ochiq bo'lsa ham).
 *
 * QACHON yoqilishini telefon hal QILMAYDI — server aytadi
 * (`GET /driver-tracking/me`, faqat haydovchi yo'lda bo'lganda `track: true`).
 * Server nuqtalarga «endi kerak emas» deb javob bersa, vazifa o'zini
 * to'xtatadi. Internet bo'lmasa nuqtalar navbatda yig'iladi va keyin
 * jo'natiladi (server kechikkan safar oxirini ham qabul qiladi).
 *
 * `defineTask` modul darajasida chaqirilishi SHART — ilova yopiq bo'lganda
 * OS vazifani ilovaning boshlang'ich kodidan qidiradi (`app/_layout.tsx`
 * bu faylni import qiladi).
 */
export const DRIVER_LOCATION_TASK = 'cleanet-driver-location';

const QUEUE_KEY = 'cleanet-driver-track-queue';
/** Navbat chegarasi — uzoq internetsiz qolsa telefon xotirasi to'lmasin. */
const QUEUE_MAX = 600;
/** Server bir so'rovda shuncha qabul qiladi (`DRIVER_TRACK_MAX_BATCH`). */
const BATCH = 200;

export function toTrackPoint(loc: Location.LocationObject): TrackPointInput {
  return {
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    accuracy: loc.coords.accuracy ?? undefined,
    speed: loc.coords.speed != null && loc.coords.speed >= 0 ? loc.coords.speed : undefined,
    recordedAt: new Date(loc.timestamp).toISOString(),
  };
}

async function readQueue(): Promise<TrackPointInput[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as TrackPointInput[]) : [];
  } catch {
    return [];
  }
}

async function writeQueue(points: TrackPointInput[]) {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(points.slice(-QUEUE_MAX)));
}

export async function enqueuePoints(points: TrackPointInput[]) {
  if (points.length === 0) return;
  const queue = await readQueue();
  await writeQueue([...queue, ...points]);
}

let flushing: Promise<void> | null = null;

/** Navbatni serverga jo'natadi. Server «kerak emas» desa kuzatuvni to'xtatadi. */
export function flushQueue(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    try {
      const auth = useAuthStore.getState();
      // Ilova yopiq bo'lganda OS vazifani «sovuq» ishga tushiradi — token
      // hali xotiraga o'qilmagan bo'ladi.
      if (!auth.hydrated) await auth.hydrate();
      if (!useAuthStore.getState().token) return;

      let queue = await readQueue();
      while (queue.length > 0) {
        const batch = queue.slice(0, BATCH);
        const res = await driverTrackingApi.sendPoints(batch);
        queue = queue.slice(batch.length);
        await writeQueue(queue);
        if (!res.track) {
          await stopDriverTracking();
          break;
        }
      }
    } catch {
      // Internet yo'q yoki server javob bermadi — navbat saqlanadi, keyingi
      // nuqta bilan qayta urinamiz.
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

export async function stopDriverTracking() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
    }
  } catch {
    // Vazifa ro'yxatdan o'tmagan (masalan Expo Go) — to'xtatadigan narsa yo'q.
  }
}

TaskManager.defineTask(DRIVER_LOCATION_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
  await enqueuePoints(locations.map(toTrackPoint));
  await flushQueue();
});
