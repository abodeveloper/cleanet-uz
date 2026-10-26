import { hasMapCoordinates, parseMapCoordinate } from '@/lib/geocode';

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

const PICKUP_COLOR = '#0ea5e9';
const DELIVERY_COLOR = '#14d34b';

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
  const color = phase === 'pickup' ? PICKUP_COLOR : DELIVERY_COLOR;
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
