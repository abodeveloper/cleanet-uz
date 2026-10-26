import { useQuery } from '@tanstack/react-query';
import { api, type PaginatedResponse } from '@/api';
import { hasMapCoordinates, parseMapCoordinate } from '@/lib/geocode';
import type { DriverMapStop } from '@/modules/driver-tracking';
import type { DriverTask } from '../types/order.types';
import { DRIVER_MAP_STAGES } from '../utils/driver-map-stages';

/**
 * Haydovchi xaritasi pinlari — `/orders/my-tasks` (ro‘yxat bilan bir manba).
 * Yangi `my-map` endpoint deploy bo‘lmagan bo‘lsa ham ishlaydi; GPS shart emas.
 */
export function useDriverMapStops(enabled = true) {
  return useQuery({
    queryKey: ['orders', 'driver-map-stops'],
    queryFn: loadDriverMapStops,
    enabled,
    refetchInterval: 30_000,
  });
}

async function loadDriverMapStops(): Promise<{
  stops: DriverMapStop[];
  missingCoords: number;
}> {
  const pages = await Promise.all(
    DRIVER_MAP_STAGES.map(async ({ phase, stage }) => {
      const { data } = await api.get<PaginatedResponse<DriverTask>>(
        '/orders/my-tasks',
        { params: { phase, stage, page: 1, limit: 100 } },
      );
      return data.data.map((task) => ({ task, phase, stage }));
    }),
  );

  const seen = new Set<string>();
  const stops: DriverMapStop[] = [];
  let missingCoords = 0;

  for (const row of pages.flat()) {
    if (seen.has(row.task.id)) continue;
    seen.add(row.task.id);
    const lat = parseMapCoordinate(row.task.customer?.locationLat);
    const lng = parseMapCoordinate(row.task.customer?.locationLng);
    if (
      lat == null ||
      lng == null ||
      !hasMapCoordinates(
        row.task.customer?.locationLat,
        row.task.customer?.locationLng,
      )
    ) {
      missingCoords += 1;
      continue;
    }
    stops.push({
      id: row.task.id,
      orderNumber: row.task.orderNumber,
      phase: row.phase,
      stage: row.stage,
      customerName: row.task.customer?.fullName ?? null,
      address: row.task.customer?.address ?? null,
      customerLat: lat,
      customerLng: lng,
    });
  }

  return { stops, missingCoords };
}
