import { hasMapCoordinates, parseMapCoordinate } from '@/lib/geocode';

/** Olib kelish — ko‘k, yetkazish — yashil (admin «haydovchida/navbatda» emas). */
export const DRIVER_MAP_PIN_COLOR = {
  pickup: '#0ea5e9',
  delivery: '#14d34b',
} as const;

/** Haydovchi xaritasidagi bitta buyurtma nuqtasi. */
export type DriverTaskMapPin = {
  id: string;
  lat: number;
  lng: number;
  /** Doira ichida: reys raqami yoki buyurtma №. */
  label: string;
  orderNumber: number | string;
  customerName: string | null;
  address: string | null;
  /** Olib kelish — ko‘k, yetkazish — yashil. */
  color: string;
};

/**
 * Bosqich → ro‘yxat tab kaliti (`tasks.driver.tabs.pickupEnRoute` …).
 * Xarita kartasida «nima qilish» ostida holat shu nom bilan chiqadi.
 */
export function driverMapStageTabKey(
  phase: 'pickup' | 'delivery',
  stage: string,
): string {
  const camel = stage.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  const capped = camel.charAt(0).toUpperCase() + camel.slice(1);
  return `tasks.driver.tabs.${phase}${capped}`;
}

type TaskLike = {
  id: string;
  orderNumber: number | string;
  customer?: {
    fullName?: string | null;
    address?: string | null;
    locationLat?: string | number | null;
    locationLng?: string | number | null;
  } | null;
};

/**
 * Joriy bosqichdagi vazifalardan xarita pinlari.
 * Koordinatasizlari tashlanadi — ular xaritada chalkashtirmasligi uchun
 * alohida «N ta pinsiz» izohida sanalaadi.
 */
export function driverTaskMapPins(
  tasks: TaskLike[],
  phase: 'pickup' | 'delivery',
): { pins: DriverTaskMapPin[]; missingCoords: number } {
  const color = DRIVER_MAP_PIN_COLOR[phase];
  const pins: DriverTaskMapPin[] = [];
  let missingCoords = 0;

  tasks.forEach((task, index) => {
    const lat = parseMapCoordinate(task.customer?.locationLat);
    const lng = parseMapCoordinate(task.customer?.locationLng);
    if (
      lat == null ||
      lng == null ||
      !hasMapCoordinates(task.customer?.locationLat, task.customer?.locationLng)
    ) {
      missingCoords += 1;
      return;
    }
    pins.push({
      id: task.id,
      lat,
      lng,
      label: String(index + 1),
      orderNumber: task.orderNumber,
      customerName: task.customer?.fullName?.trim() || null,
      address: task.customer?.address?.trim() || null,
      color,
    });
  });

  return { pins, missingCoords };
}
