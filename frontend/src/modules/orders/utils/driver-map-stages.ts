/**
 * Haydovchi xaritasidagi ochiq vazifalar — ro‘yxatdagi bilan bir xil
 * bosqichlar (yakunlanganlar yo‘q). GPS shart emas: mijoz pinlari shu
 * yerlardan yig‘iladi (`/orders/my-tasks`).
 */
export const DRIVER_MAP_STAGES = [
  { phase: 'pickup' as const, stage: 'pool' },
  { phase: 'pickup' as const, stage: 'assigned' },
  { phase: 'pickup' as const, stage: 'en_route' },
  { phase: 'pickup' as const, stage: 'in_van' },
  { phase: 'delivery' as const, stage: 'pool' },
  { phase: 'delivery' as const, stage: 'assigned' },
  { phase: 'delivery' as const, stage: 'in_van' },
  { phase: 'delivery' as const, stage: 'en_route' },
] as const;

export type DriverMapStageRef = (typeof DRIVER_MAP_STAGES)[number];
